"""Submit Kandinsky Q8 through FIBO's existing private ComfyUI API."""
import uuid,time
from pathlib import Path
import requests
from PIL import Image
from comfy_backend import public_execution_failure, BASE, ComfyError, RenderCancelled, node
from paths import AI_PYTHON, COMFY, MANAGED_INSTALL, OUTPUTS, WORKSPACE
from staged_inputs import StagedInputs
from pixel_policy import UPSCALE
MODEL=WORKSPACE/"models"/"diffusers"/"Kandinsky-ImageSR-2.0-GGUF"
FILES={"Kandinsky-ImageSR-2.0-x1-Q8_0.gguf":4243504000,"vae/diffusion_pytorch_model.safetensors":167666902}
def ready():
    deps = AI_PYTHON.parent.parent / "Lib" / "site-packages" if MANAGED_INSTALL else COMFY / "python-dependencies"
    return (COMFY/"custom_nodes"/"kandinsky-imagesr"/"__init__.py").is_file() and (deps/"diffusers"/"__init__.py").is_file() and (MODEL/"model_index.json").is_file() and (MODEL/"verified-sha256.json").is_file() and all((MODEL/name).is_file() and (MODEL/name).stat().st_size==size for name,size in FILES.items())
def validate_settings(settings):
    if not isinstance(settings,dict): raise ValueError("Invalid upscale settings.")
    factor,creativity=settings.get("upscale_factor",2),settings.get("creativity",4)
    if type(factor) is not int or factor not in (1,2,4) or type(creativity) is not int or not 0<=creativity<=8:
        raise ValueError("Choose scale 1, 2 or 4 and creativity 0–8.")
    return {"upscale_factor":factor,"creativity":creativity}
def build_graph(filename,prefix,settings):
    return {
        "1": node("LoadImage", image=filename),
        "4": node("LoadKandinskyImageSR", model=str(MODEL),
                  transformer_weights=str(MODEL/"Kandinsky-ImageSR-2.0-x1-Q8_0.gguf"),
                  compile_vae_decoder=False),
        "2": node("KandinskyImageSRUpscale", imagesr_model=["4",0], image=["1",0],
                  scale="x"+str(settings["upscale_factor"]), creativity=settings["creativity"]),
        "3": node("SaveImage", images=["2",0], filename_prefix=prefix),
    }
def upscale(image,settings,cancel=None):
    if cancel is not None and cancel.is_set(): raise RenderCancelled()
    if not ready(): raise ComfyError("Kandinsky Q8 installation incomplete.")
    factor=settings["upscale_factor"]
    UPSCALE.validate(image.width*factor,image.height*factor,"Upscale output")
    job=uuid.uuid4().hex
    prefix="upscale-"+job
    staged=StagedInputs(COMFY/"input",job)
    completed=False
    try:
        filename=staged.save(image)
        started=time.perf_counter()
        payload={"prompt":build_graph(filename,prefix,settings)}
        staged.submitting=True
        response=requests.post(BASE+"/prompt",json=payload,timeout=15)
        if not response.ok:
            if response.status_code == 400: staged.submitting=False
            raise ComfyError("AI worker rejected the workflow. Check Studio logs and try again.")
        prompt_id=response.json()["prompt_id"]
        interrupt_sent = False
        while time.perf_counter()-started<960:
            response=requests.get(f"{BASE}/history/{prompt_id}",timeout=10); response.raise_for_status()
            history=response.json().get(prompt_id)
            if history is not None: completed=True; break
            if cancel is not None and cancel.is_set() and not interrupt_sent:
                requests.post(BASE + "/queue", json={"delete": [prompt_id]}, timeout=10).raise_for_status()
                queued = requests.get(BASE + "/queue", timeout=10)
                queued.raise_for_status()
                if any(entry[1] == prompt_id for entry in queued.json()["queue_running"]):
                    requests.post(BASE + "/interrupt", json={"prompt_id": prompt_id}, timeout=10).raise_for_status()
                else:
                    completed = True
                    final = requests.get(f"{BASE}/history/{prompt_id}", timeout=10)
                    final.raise_for_status()
                    history = final.json().get(prompt_id)
                    if history is None: raise RenderCancelled()
                    break
                interrupt_sent = True
            time.sleep(.25)
        else: raise ComfyError("Kandinsky workflow timed out.")
        if history["status"]["status_str"]!="success":
            if cancel is not None and cancel.is_set(): raise RenderCancelled()
            errors=[item.get("exception_message","") for kind,item in history["status"]["messages"] if kind=="execution_error"]
            raise ComfyError(public_execution_failure(errors))
        name=history["outputs"]["3"]["images"][0]["filename"]
        if Path(name).name!=name or not name.startswith(prefix+"_"): raise ComfyError("Unexpected output filename.")
        output=OUTPUTS/name
        with Image.open(output) as result:
            if result.size!=(image.width*factor,image.height*factor): raise ComfyError("Unexpected output size.")
        return {"path":output,"seconds":round(time.perf_counter()-started,3)}
    except requests.RequestException as exc: raise ComfyError("ComfyUI backend did not respond.") from exc
    except (KeyError, IndexError, TypeError, OSError) as exc: raise ComfyError("AI worker did not produce a valid result. Check Studio logs and try again.") from exc
    finally:
        staged.finish(completed)
