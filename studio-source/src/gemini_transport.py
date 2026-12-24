
"""Bounded Gemini REST transport for the ComfyUI VGL node; no SDK required."""
import base64
import io
import json
import os
import re
import subprocess
import sys
import threading
import time

import requests

MODEL = "gemini-3.5-flash-lite"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
SLOT = threading.BoundedSemaphore(1)
_CLEANUP_FAILED = False

class GeminiError(RuntimeError):
    pass

IMAGE_WIRE_BYTES = 60 * 1024
MAX_REQUEST_BYTES = 500 * 1024


def image_part(image, *, mask=False):
    """Bound Gemini previews without changing the inputs used for local rendering."""
    from PIL import Image

    image = image.copy()
    alpha = "A" in image.getbands() or "transparency" in image.info
    if mask:
        image = image.convert("L")
    elif alpha:
        image = image.convert("RGBA")
    else:
        image = image.convert("RGB")

    # Resize working copies only. For masks, keep the original grayscale values;
    # nearest-neighbor never creates new levels and PNG adds no JPEG artifacts.
    image.thumbnail((1024, 1024), Image.Resampling.NEAREST if mask else Image.Resampling.LANCZOS)
    while True:
        formats = [("PNG", None)] if mask or alpha else [("JPEG", q) for q in (87, 78, 68, 56)]
        for fmt, quality in formats:
            buf = io.BytesIO()
            if quality is None:
                image.save(buf, format=fmt, optimize=True)
            else:
                image.save(buf, format=fmt, quality=quality, optimize=True)
            if buf.tell() <= IMAGE_WIRE_BYTES:
                return {"inlineData": {"mimeType": "image/png" if fmt == "PNG" else "image/jpeg",
                                       "data": base64.b64encode(buf.getvalue()).decode("ascii")}}
        size = (max(1, int(image.width * .8)), max(1, int(image.height * .8)))
        if size == image.size:
            raise GeminiError("A Gemini image preview could not fit in the upload limit.")
        image = image.resize(size, Image.Resampling.NEAREST if mask else Image.Resampling.LANCZOS)





# Fixed strings are the public error contract; no exception text or credentials.
GEMINI_FAILURE_MESSAGES = {
    "gemini_timeout": "Gemini timed out. No image was rendered.",
    "gemini_auth": "Gemini authentication failed. Check the API key.",
    "gemini_quota": "Gemini quota or rate limit reached.",
    "gemini_offline": "Gemini could not be reached. No image was rendered.",
    "gemini_invalid": "Gemini returned an invalid or blocked VGL response.",
    "gemini_incomplete": "Gemini did not finish a VGL response.",
    "gemini_key": "Gemini API key is not configured.",
    "gemini_upload": "Gemini's prompt and image previews exceed the upload limit. No image was rendered.",
    "gemini_busy": "A previous Gemini request is still closing. Try again shortly.",
    "gemini_cleanup": "Gemini request cleanup could not be confirmed. Restart Studio before retrying Gemini.",
    "gemini_launch": "The Gemini VGL request could not start.",
    "gemini_http": "Gemini returned an HTTP error. Try again later.",
}
def gemini_failure_code(details):
    value = str(details or "").lower()
    for code, message in GEMINI_FAILURE_MESSAGES.items():
        if message.lower() in value:
            return code
    if ("gemini returned invalid vgl json" in value or
            "gemini returned vgl that failed validation" in value or
            "a gemini edit needs a source image" in value):
        return "gemini_invalid"
    if re.search(r"gemini returned http [1-5]\d\d\b", value):
        return "gemini_http"
    return None

def _error(code):
    return GeminiError(GEMINI_FAILURE_MESSAGES[code])

MAX_RESPONSE_BYTES = 2 * 1024 * 1024
CLEANUP_SECONDS = 2.0

def _response_text(res, *, stream):
    if res.status_code in (401,403): raise _error("gemini_auth")
    if res.status_code == 429: raise _error("gemini_quota")
    if not 200 <= res.status_code < 300:
        raise GeminiError(f"Gemini returned HTTP {int(res.status_code)}.")
    try:
        if stream:
            chunks = bytearray()
            for chunk in res.iter_content(chunk_size=8192):
                chunks.extend(chunk)
                if len(chunks) > MAX_RESPONSE_BYTES: raise _error("gemini_invalid")
            doc = json.loads(chunks)
        else:
            doc = res.json()
        candidate = doc["candidates"][0]
        if candidate.get("finishReason") != "STOP":
            raise _error("gemini_incomplete")
        text = "".join(p["text"] for p in candidate["content"]["parts"]
                       if "text" in p and not p.get("thought"))
        if not text or not isinstance(json.loads(text), dict):
            raise _error("gemini_invalid")
        return text
    except (requests.exceptions.JSONDecodeError, ValueError, KeyError, TypeError, IndexError, AttributeError):
        raise _error("gemini_invalid") from None

def _request(url, payload, key, timeout, post=None):
    try:
        with requests.Session() as session:
            session.trust_env = False
            # No redirects or retries; the parent imposes the absolute deadline.
            kwargs={"json":payload,"headers":{"x-goog-api-key":key},
                    "allow_redirects":False,"timeout":(min(4,timeout),timeout)}
            if post is not None:  # legacy injection seam for offline unit tests only
                return _response_text(post(url,**kwargs),stream=False)
            with session.post(url,stream=True,**kwargs) as response:
                return _response_text(response,stream=True)
    except GeminiError: raise
    except requests.Timeout: raise _error("gemini_timeout") from None
    except requests.RequestException: raise _error("gemini_offline") from None

def _worker():
    # Parent owns the process before delivering private input through stdin.
    # Never print prompts, credentials, raw diagnostics or traceback.
    try:
        req=json.loads(sys.stdin.buffer.read(MAX_REQUEST_BYTES+4096))
        text=_request(req["url"],req["payload"],req["key"],req["timeout"])
        result={"text":text}
    except GeminiError as exc:
        message=str(exc)
        code=gemini_failure_code(message) or "gemini_invalid"
        result={"code":code}
        if code=="gemini_http":
            match=re.fullmatch(r"Gemini returned HTTP ([1-5]\d\d)\.",message)
            if match: result["status"]=int(match.group(1))
    except Exception:
        result={"code":"gemini_launch"}
    sys.stdout.buffer.write(json.dumps(result,ensure_ascii=True).encode("utf-8"))
    sys.stdout.buffer.flush()



class _WindowsJob:
    """Own exactly this helper; Windows kills it if the parent exits."""
    def __init__(self):
        self.handle=None
        if os.name != "nt":
            # Pinokio release is Windows-only. Fail closed on unsupported OS.
            raise _error("gemini_launch")
        import ctypes as c
        from ctypes import wintypes as w
        dll=c.WinDLL("kernel32",use_last_error=True)
        dll.CreateJobObjectW.argtypes=[c.c_void_p,w.LPCWSTR]
        dll.CreateJobObjectW.restype=w.HANDLE
        dll.SetInformationJobObject.argtypes=[w.HANDLE,c.c_int,c.c_void_p,w.DWORD]
        dll.SetInformationJobObject.restype=w.BOOL
        dll.AssignProcessToJobObject.argtypes=[w.HANDLE,w.HANDLE]
        dll.AssignProcessToJobObject.restype=w.BOOL
        dll.CloseHandle.argtypes=[w.HANDLE]
        dll.CloseHandle.restype=w.BOOL
        class Basic(c.Structure):
            _fields_=[("PerProcessUserTimeLimit",c.c_int64),("PerJobUserTimeLimit",c.c_int64),
                      ("LimitFlags",w.DWORD),("MinimumWorkingSetSize",c.c_size_t),
                      ("MaximumWorkingSetSize",c.c_size_t),("ActiveProcessLimit",w.DWORD),
                      ("Affinity",c.c_size_t),("PriorityClass",w.DWORD),("SchedulingClass",w.DWORD)]
        class Counters(c.Structure):
            _fields_=[(n,c.c_uint64) for n in ("ReadOperationCount","WriteOperationCount","OtherOperationCount","ReadTransferCount","WriteTransferCount","OtherTransferCount")]
        class Extended(c.Structure):
            _fields_=[("BasicLimitInformation",Basic),("IoInfo",Counters),
                      ("ProcessMemoryLimit",c.c_size_t),("JobMemoryLimit",c.c_size_t),
                      ("PeakProcessMemoryUsed",c.c_size_t),("PeakJobMemoryUsed",c.c_size_t)]
        self.dll=dll
        self.handle=dll.CreateJobObjectW(None,None)
        if not self.handle: raise _error("gemini_launch")
        info=Extended(); info.BasicLimitInformation.LimitFlags=0x2000 # KILL_ON_JOB_CLOSE
        if not dll.SetInformationJobObject(self.handle,9,c.byref(info),c.sizeof(info)):
            self.close(); raise _error("gemini_launch")

    def assign(self,proc):
        if not self.dll.AssignProcessToJobObject(self.handle,int(proc._handle)):
            raise _error("gemini_launch")

    def close(self):
        if self.handle:
            if not self.dll.CloseHandle(self.handle): raise _error("gemini_cleanup")
            self.handle=None

def _spawn():
    return subprocess.Popen([sys.executable,"-I","-B",os.path.abspath(__file__),"--gemini-worker"],
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW,close_fds=True)

def _cleanup(proc, thread, job, *, clock=time.monotonic):
    """Return true only after process death and IPC completion are confirmed."""
    end=clock()+CLEANUP_SECONDS
    reliable=True
    try:
        if proc is not None and proc.poll() is None:
            try: proc.kill()
            except OSError: pass
        # Closing the job is an independent kill guarantee, including parent exit.
        if job is not None:
            try: job.close()
            except GeminiError: reliable=False
        if proc is not None:
            try: proc.wait(timeout=max(0,end-clock()))
            except (OSError,subprocess.TimeoutExpired): reliable=False
            if proc.poll() is None: reliable=False
        if thread is not None and thread.ident is not None:
            thread.join(max(0,end-clock()))
            if thread.is_alive(): reliable=False
        if proc is not None and (thread is None or not thread.is_alive()):
            for pipe in (proc.stdin,proc.stdout):
                if pipe is not None:
                    try: pipe.close()
                    except OSError: reliable=False
    except Exception:
        reliable=False
    return reliable

def generate(system, parts, key, check_interrupt, *, post=None, clock=time.monotonic, timeout=10):
    global _CLEANUP_FAILED
    check_interrupt()
    if not key or not key.isascii() or any(c.isspace() for c in key) or len(key)>200:
        raise _error("gemini_key")
    if not isinstance(timeout,(int,float)) or not 0 < timeout <= 60:
        raise _error("gemini_launch")
    payload={"systemInstruction":{"parts":[{"text":system}]},
             "contents":[{"role":"user","parts":parts}],
             "generationConfig":{"responseMimeType":"application/json","maxOutputTokens":2048,"thinkingConfig":{"thinkingLevel":"MINIMAL"}}}
    if len(json.dumps(payload).encode("utf-8"))>MAX_REQUEST_BYTES:
        raise _error("gemini_upload")
    if _CLEANUP_FAILED: raise _error("gemini_cleanup")
    if not SLOT.acquire(blocking=False):
        raise _error("gemini_cleanup" if _CLEANUP_FAILED else "gemini_busy")
    proc=thread=job=None
    owned=True
    deadline=clock()+timeout
    try:
        if post is not None:
            # Explicit in-process unit-test injection, not used by production.
            text=_request(URL,payload,key,timeout,post)
            check_interrupt()
            if clock()>=deadline: raise _error("gemini_timeout")
            return text
        request=json.dumps({"url":URL,"payload":payload,"key":key,"timeout":timeout}).encode("utf-8")
        try:
            job=_WindowsJob()
            proc=_spawn()
            job.assign(proc)
        except (OSError,RuntimeError) as exc:
            if isinstance(exc,GeminiError): raise
            raise _error("gemini_launch") from None
        check_interrupt()
        if clock()>=deadline: raise _error("gemini_timeout")
        done=threading.Event()
        result=[]
        def communicate():
            try:
                out,_=proc.communicate(request)
                result.append(out if proc.returncode==0 else None)
            except Exception:
                result.append(None)
            finally:
                done.set()
        try:
            thread=threading.Thread(target=communicate,daemon=True,name="gemini-ipc")
            thread.start()
        except (OSError,RuntimeError):
            raise _error("gemini_launch") from None
        while not done.is_set():
            check_interrupt()
            remaining=deadline-clock()
            if remaining<=0: raise _error("gemini_timeout")
            done.wait(min(.05,remaining))
        check_interrupt()
        if clock()>=deadline: raise _error("gemini_timeout")
        try:
            reply=json.loads(result[0])
            if "code" in reply:
                code=reply["code"]
                if code not in GEMINI_FAILURE_MESSAGES: raise _error("gemini_invalid")
                status=reply.get("status")
                if code=="gemini_http" and type(status) is int and 100<=status<=599:
                    raise GeminiError(f"Gemini returned HTTP {status}.")
                raise _error(code)
            text=reply["text"]
            if not isinstance(json.loads(text),dict): raise _error("gemini_invalid")
        except (ValueError,TypeError,IndexError,KeyError):
            raise _error("gemini_invalid") from None
        if clock()>=deadline: raise _error("gemini_timeout")
        return text
    finally:
        # Never release the one-request slot before the owned process and IPC
        # terminate. If ownership cannot be proven, keep the slot closed.
        if proc is not None or job is not None:
            owned=_cleanup(proc,thread,job)
        if owned:
            SLOT.release()
            if sys.exc_info()[0] is None: check_interrupt()
        else:
            _CLEANUP_FAILED=True
            raise _error("gemini_cleanup") from None

if __name__=="__main__" and sys.argv[1:]==["--gemini-worker"]:
    _worker()
