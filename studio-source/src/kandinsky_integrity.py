"""Verify the approved Kandinsky installation off the UI/health path."""
import hashlib
import json
import re
from pathlib import Path
from threading import Lock,Thread

from staged_inputs import redirected

NAMES=frozenset(("Kandinsky-ImageSR-2.0-x1-Q8_0.gguf","vae/diffusion_pytorch_model.safetensors",
                 "model_index.json","transformer/config.json","vae/config.json"))
VERIFYING="Verifying the Kandinsky upscale model. Please wait."
REPAIR="Kandinsky upscale model integrity check failed. Repair the Studio installation."
_lock=Lock()
_states={}

def fingerprint(path):
    if redirected(path) or not path.is_file():
        raise ValueError("Missing or redirected installation file.")
    s=path.stat()
    return s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns

def inventory(model,manifest,release_manifest,weight_sizes):
    model=Path(model)
    manifest=Path(manifest)
    release_manifest=Path(release_manifest)
    marker=model/"verified-sha256.json"
    if redirected(model) or any(redirected(model/x) for x in ("transformer","vae")):
        raise ValueError("Redirected model folder.")
    m_ident=fingerprint(manifest)
    rows=json.loads(manifest.read_text(encoding="utf-8"))["model_files"]
    specs={}
    for row in rows:
        if "upscale" not in row.get("capabilities",[]):continue
        name=row["path"];n=row["bytes"];h=row["sha256"]
        if name not in NAMES or name in specs or type(n) is not int or n<=0 or not isinstance(h,str) or not re.fullmatch(r"[0-9a-f]{64}",h):
            raise ValueError("Invalid release model inventory.")
        specs[name]=(n,h)
    if set(specs)!=NAMES or any(specs[name][0]!=size for name,size in weight_sizes.items()):
        raise ValueError("Incomplete release model inventory.")
    # The launcher manifest independently pins the installed model payloads.
    # A modified local marker or model inventory cannot authorize other bytes.
    release_ident=fingerprint(release_manifest)
    release=json.loads(release_manifest.read_text(encoding="utf-8"))
    prefix="runtime/ai/models/diffusers/Kandinsky-ImageSR-2.0-GGUF/"
    approved={}
    for row in release["payload"]:
        for dest in row["destinations"]:
            if not dest.startswith(prefix):continue
            name=dest[len(prefix):]
            if name in approved:raise ValueError("Duplicate approved model destination.")
            approved[name]=(row["bytes"],row["sha256"])
    if approved!=specs:raise ValueError("Model inventory differs from the launcher release.")
    marker_ident=fingerprint(marker)
    if json.loads(marker.read_text(encoding="utf-8"))!={n:h for n,(_,h) in specs.items()}:
        raise ValueError("Invalid verified model marker.")
    files=[]
    for name,(n,h) in sorted(specs.items()):
        f=model/name;ident=fingerprint(f)
        if ident[2]!=n:raise ValueError("Model file size differs.")
        files.append((f,ident,h))
    if m_ident!=fingerprint(manifest) or release_ident!=fingerprint(release_manifest) or marker_ident!=fingerprint(marker):
        raise ValueError("Installation changed during verification.")
    signature=(m_ident,release_ident,marker_ident,tuple((str(f),i,h) for f,i,h in files))
    return signature,files

def _verify(key,signature,files,model,manifest,release_manifest,weight_sizes):
    passed=False
    try:
        for file,ident,h in files:
            with file.open("rb") as f:
                if hashlib.file_digest(f,"sha256").hexdigest()!=h:
                    raise ValueError("Model fingerprint differs.")
            if fingerprint(file)!=ident:
                raise ValueError("Model changed during verification.")
        passed=inventory(model,manifest,release_manifest,weight_sizes)[0]==signature
    except (OSError,ValueError,KeyError,TypeError,RuntimeError,AttributeError):
        passed=False
    finally:
        with _lock:
            if _states.get(key)==(signature,"verifying"):
                _states[key]=(signature,"ready" if passed else "failed")

def readiness_reason(model,manifest,release_manifest,weight_sizes):
    key=(str(Path(model).resolve()),str(Path(manifest).resolve()),str(Path(release_manifest).resolve()))
    try:
        signature,files=inventory(model,manifest,release_manifest,weight_sizes)
    except (OSError,ValueError,KeyError,TypeError,RuntimeError,AttributeError):
        with _lock:
            if _states.get(key,(None,None))[1]!="verifying":
                _states.pop(key,None)
        return REPAIR
    with _lock:
        prior=_states.get(key)
        if prior is not None:
            if prior[0]==signature:
                return {"ready":None,"verifying":VERIFYING,"failed":REPAIR}[prior[1]]
            if prior[1]=="verifying":return VERIFYING
        _states[key]=(signature,"verifying")
        Thread(target=_verify,args=(key,signature,files,model,manifest,release_manifest,dict(weight_sizes)),
               name="kandinsky-model-verification",daemon=True).start()
    return VERIFYING
