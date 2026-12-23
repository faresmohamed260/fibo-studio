
"""Bounded Gemini REST transport for the ComfyUI VGL node; no SDK required."""
import base64
import io
import json
import queue
import threading
import time

import requests

MODEL = "gemini-3.5-flash-lite"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
SLOT = threading.BoundedSemaphore(1)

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




def generate(system, parts, key, check_interrupt, *, post=None, clock=time.monotonic, timeout=42):
    check_interrupt()
    if not key or not key.isascii() or any(c.isspace() for c in key):
        raise GeminiError("Gemini API key is not configured.")
    payload = {"systemInstruction": {"parts": [{"text": system}]},
               "contents": [{"role": "user", "parts": parts}],
               "generationConfig": {"responseMimeType": "application/json", "maxOutputTokens": 2048, "thinkingConfig": {"thinkingLevel": "MINIMAL"}}}
    if len(json.dumps(payload).encode("utf-8")) > MAX_REQUEST_BYTES:
        raise GeminiError("Gemini's prompt and image previews exceed the upload limit. No image was rendered.")
    if not SLOT.acquire(blocking=False):
        raise GeminiError("A previous Gemini request is still closing. Try again shortly.")
    answer = queue.Queue(maxsize=1)

    def send():
        try:
            with requests.Session() as session:
                session.trust_env = False
                res = (post or session.post)(URL, json=payload, headers={"x-goog-api-key": key},
                                             allow_redirects=False, timeout=(4, min(36, timeout)))
                if res.status_code in (401, 403):
                    raise GeminiError("Gemini authentication failed. Check the API key.")
                if res.status_code == 429:
                    raise GeminiError("Gemini quota or rate limit reached.")
                if not 200 <= res.status_code < 300:
                    raise GeminiError(f"Gemini returned HTTP {res.status_code}.")
                doc = res.json()
                candidate = doc["candidates"][0]
                if candidate.get("finishReason") != "STOP":
                    raise GeminiError("Gemini did not finish a VGL response.")
                text = "".join(p["text"] for p in candidate["content"]["parts"]
                               if "text" in p and not p.get("thought"))
                if not text or not isinstance(json.loads(text), dict):
                    raise GeminiError("Gemini returned invalid VGL JSON.")
                answer.put((text, None))
        except GeminiError as exc:
            answer.put((None, str(exc)))
        except requests.Timeout:
            answer.put((None, "Gemini timed out. No image was rendered."))
        except requests.RequestException:
            answer.put((None, "Gemini could not be reached. No image was rendered."))
        except (ValueError, KeyError, TypeError, IndexError, AttributeError):
            answer.put((None, "Gemini returned an invalid or blocked VGL response."))
        finally:
            SLOT.release()
    thread = threading.Thread(target=send, daemon=True, name="gemini-vgl")
    try:
        thread.start()
    except RuntimeError:
        SLOT.release()
        raise GeminiError("The Gemini VGL request could not start.") from None
    deadline = clock() + timeout
    while clock() < deadline:
        check_interrupt()
        try:
            text, error = answer.get(timeout=0.1)
        except queue.Empty:
            continue
        check_interrupt()
        if error is not None:
            raise GeminiError(error)
        return text
    raise GeminiError("Gemini timed out. No image was rendered.")
