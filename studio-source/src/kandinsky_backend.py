"""Submit Kandinsky Q8 through FIBO's existing private ComfyUI API."""
import re,time,uuid
import requests
from PIL import Image
from paths import AI_PYTHON, COMFY, MANAGED_INSTALL, OUTPUTS, WORKSPACE, ROOT
from staged_inputs import StagedInputs,redirected
from pixel_policy import UPSCALE
from comfy_backend import public_execution_failure, BASE, ComfyError, RenderCancelled, node
from kandinsky_integrity import readiness_reason as model_readiness,REPAIR
import native_prompt_guard as guard

MODEL=WORKSPACE/"models"/"diffusers"/"Kandinsky-ImageSR-2.0-GGUF"
MODEL_MANIFEST=ROOT/"docs"/"first-run-model-manifest.json"
MODEL_RELEASE_MANIFEST=ROOT.parent/"release-manifest.json"
FILES={"Kandinsky-ImageSR-2.0-x1-Q8_0.gguf":4243504000,"vae/diffusion_pytorch_model.safetensors":167666902}
JOB_SECONDS=960
RECONCILE_SECONDS=8

def readiness_reason():
    deps=AI_PYTHON.parent.parent/"Lib"/"site-packages" if MANAGED_INSTALL else COMFY/"python-dependencies"
    required=(COMFY/"custom_nodes"/"kandinsky-imagesr"/"__init__.py",deps/"diffusers"/"__init__.py")
    try:
        if any(not f.is_file() or redirected(f) for f in required):return REPAIR
    except OSError:
        return REPAIR
    return model_readiness(MODEL,MODEL_MANIFEST,MODEL_RELEASE_MANIFEST,FILES)

def ready():
    return readiness_reason() is None

def validate_settings(settings):
    if not isinstance(settings,dict): raise ValueError("Invalid upscale settings.")
    factor,creativity=settings.get("upscale_factor",2),settings.get("creativity",4)
    if type(factor) is not int or factor not in (1,2,4) or type(creativity) is not int or not 0<=creativity<=8:
        raise ValueError("Choose scale 1, 2 or 4 and creativity 0–8.")
    return {"upscale_factor":factor,"creativity":creativity}

def build_graph(filename,prefix,settings):
    settings=validate_settings(settings)
    return {
        "1": node("LoadImage", image=filename),
        "4": node("LoadKandinskyImageSR", model=str(MODEL),
                  transformer_weights=str(MODEL/"Kandinsky-ImageSR-2.0-x1-Q8_0.gguf"),
                  compile_vae_decoder=False),
        "2": node("KandinskyImageSRUpscale", imagesr_model=["4",0], image=["1",0],
                  scale="x"+str(settings["upscale_factor"]), creativity=settings["creativity"]),
        "3": node("SaveImage", images=["2",0], filename_prefix=prefix),
    }

def _remaining(deadline,limit=2):
    return max(.01,min(limit,deadline-time.monotonic()))

def _history(prompt_id,timeout):
    response=requests.get(f"{BASE}/history/{prompt_id}",timeout=timeout)
    response.raise_for_status()
    value=response.json()
    if not isinstance(value,dict):raise ValueError("Invalid native history.")
    history=value.get(prompt_id)
    if history is None:return None
    if not isinstance(history,dict) or not isinstance(history.get("status"),dict) or history["status"].get("status_str") not in ("success","error"):
        raise ValueError("Invalid native history status.")
    return history

def _reconcile(prompt_id,acknowledged):
    """Bounded, targeted cancellation. Never replay POST or trust an empty unknown queue."""
    deadline=time.monotonic()+RECONCILE_SECONDS
    seen=acknowledged
    while time.monotonic()<deadline:
        try:
            if _history(prompt_id,_remaining(deadline)) is not None:return True
        except (requests.RequestException,ValueError,KeyError,TypeError):
            pass
        if time.monotonic()>=deadline:break
        try:
            # Observe the original identity before deletion. A lost acknowledgment
            # may be followed by late admission; absence alone cannot resolve it.
            q=requests.get(BASE+"/queue",timeout=_remaining(deadline));q.raise_for_status()
            running,pending=guard.queue_ids(q.json())
            seen=seen or prompt_id in running or prompt_id in pending
            if time.monotonic()>=deadline:break
            response=requests.post(BASE+"/queue",json={"delete":[prompt_id]},timeout=_remaining(deadline))
            response.raise_for_status()
            if time.monotonic()>=deadline:break
            q=requests.get(BASE+"/queue",timeout=_remaining(deadline));q.raise_for_status()
            running,pending=guard.queue_ids(q.json())
            seen=seen or prompt_id in running or prompt_id in pending
            if prompt_id in running:
                if time.monotonic()>=deadline:break
                response=requests.post(BASE+"/interrupt",json={"prompt_id":prompt_id},timeout=_remaining(deadline))
                response.raise_for_status()
            elif prompt_id not in pending and seen:
                # Acknowledged/observed work is no longer in native queue after
                # target deletion; it cannot read staged input again.
                return True
        except (requests.RequestException,ValueError,KeyError,TypeError):
            pass
        time.sleep(max(0,min(.2,deadline-time.monotonic())))
    return False

def upscale(image,settings,cancel=None):
    settings=validate_settings(settings)
    factor=settings["upscale_factor"]
    UPSCALE.validate(image.width*factor,image.height*factor,"Upscale output")
    if cancel is not None and cancel.is_set():raise RenderCancelled()
    guard.require_clear(BASE,COMFY)
    if not ready():raise ComfyError(readiness_reason() or REPAIR)
    prompt_id=str(uuid.uuid4())
    job=uuid.uuid4().hex
    prefix="upscale-"+job
    staged=StagedInputs(COMFY/"input",job)
    completed=False;acknowledged=False;success=False
    try:
        filename=staged.save(image)
        if cancel is not None and cancel.is_set():raise RenderCancelled()
        started=time.monotonic();deadline=started+JOB_SECONDS
        payload={"prompt":build_graph(filename,prefix,settings),"prompt_id":prompt_id}
        staged.submitting=True
        response=requests.post(BASE+"/prompt",json=payload,timeout=_remaining(deadline,15))
        if not response.ok:
            if response.status_code==400:staged.submitting=False
            raise ComfyError("AI worker rejected the workflow. Check Studio logs and try again.")
        if response.json().get("prompt_id")!=prompt_id:
            raise ComfyError("AI worker returned an unexpected job identity. Check Studio logs.")
        acknowledged=True
        history=None
        while time.monotonic()<deadline:
            if cancel is not None and cancel.is_set():raise RenderCancelled()
            history=_history(prompt_id,_remaining(deadline,10))
            if history is not None:
                completed=True
                break
            time.sleep(max(0,min(.25,deadline-time.monotonic())))
        if not completed:raise ComfyError("Kandinsky workflow timed out.")
        if cancel is not None and cancel.is_set():raise RenderCancelled()
        if history["status"]["status_str"]!="success":
            errors=[item.get("exception_message","") for kind,item in history["status"]["messages"] if kind=="execution_error"]
            raise ComfyError(public_execution_failure(errors))
        name=history["outputs"]["3"]["images"][0]["filename"]
        if not isinstance(name,str) or not re.fullmatch(re.escape(prefix)+r"_[0-9]+_\.png",name):
            raise ComfyError("Unexpected output filename.")
        output=OUTPUTS/name
        if redirected(output) or redirected(OUTPUTS):raise ComfyError("Unexpected output location.")
        with Image.open(output) as result:
            if result.size!=(image.width*factor,image.height*factor) or result.mode not in ("RGB","RGBA"):
                raise ComfyError("Unexpected output size or format.")
            result.load()
        if cancel is not None and cancel.is_set():raise RenderCancelled()
        success=True
        return {"path":output,"seconds":round(time.monotonic()-started,3)}
    except requests.RequestException as exc:
        if cancel is not None and cancel.is_set():raise RenderCancelled() from exc
        raise ComfyError("ComfyUI backend did not respond. Check the job status before retrying.") from exc
    except (KeyError,IndexError,TypeError,ValueError,OSError,AttributeError) as exc:
        if cancel is not None and cancel.is_set():raise RenderCancelled() from exc
        raise ComfyError("AI worker did not produce a valid result. Check Studio logs and try again.") from exc
    finally:
        if staged.submitting and not completed:
            completed=_reconcile(prompt_id,acknowledged)
            if not completed:
                guard.quarantine(BASE,COMFY,prompt_id,staged,OUTPUTS,prefix)
        staged.finish(completed)
        if not success and (completed or not staged.submitting):
            guard.remove_outputs(OUTPUTS,prefix)
