"""A private native prompt remains owned until its worker outcome is known."""
import logging
import re
from pathlib import Path
from threading import RLock

from comfy_model_recovery import ComfyError
from staged_inputs import redirected
from studio_logging import event

_LOCK=RLock()
_PENDING={}
RECOVERY_MESSAGE="AI worker has an unresolved job. Wait for recovery or restart Studio."

def key(base,runtime):
    return str(base),str(Path(runtime).resolve())

def pending(base,runtime):
    with _LOCK:
        return _PENDING.get(key(base,runtime))

def require_clear(base,runtime):
    if pending(base,runtime) is not None:
        raise ComfyError(RECOVERY_MESSAGE)

def quarantine(base,runtime,prompt_id,staged,outputs,prefix):
    with _LOCK:
        record=(prompt_id,staged,Path(outputs),prefix)
        old=_PENDING.setdefault(key(base,runtime),record)
        if old is not record and old!=record:
            raise ComfyError(RECOVERY_MESSAGE)
    event("native_prompt_unresolved",logging.WARNING,prompt_id=prompt_id)

def queue_ids(value):
    if not isinstance(value,dict):
        raise ValueError("Invalid worker queue.")
    result=[]
    for field in ("queue_running","queue_pending"):
        rows=value.get(field)
        if not isinstance(rows,list) or any(not isinstance(row,(list,tuple)) or len(row)<2 or not isinstance(row[1],str) for row in rows):
            raise ValueError("Invalid worker queue.")
        result.append({row[1] for row in rows})
    return tuple(result)

def remove_outputs(folder,prefix):
    """Only the specific failed/cancelled prompt's ordinary PNG output(s)."""
    folder=Path(folder)
    if not re.fullmatch(r"upscale-[0-9a-f]{32}",prefix) or not folder.is_dir() or redirected(folder):
        return
    pattern=re.compile(re.escape(prefix)+r"_[0-9]+_\.png")
    for p in folder.glob(prefix+"_*.png"):
        if pattern.fullmatch(p.name) and not redirected(p) and p.is_file():
            try:
                p.unlink(missing_ok=True)
            except OSError as exc:
                event("native_output_cleanup_deferred",logging.WARNING,error=exc)

def retire(base,runtime):
    """Call only after the tracked application-owned process is confirmed exited."""
    with _LOCK:
        rec=_PENDING.get(key(base,runtime))
        if rec is None:return
        prompt_id,staged,outputs,prefix=rec
        staged.finish(True)
        remove_outputs(outputs,prefix)
        del _PENDING[key(base,runtime)]
    event("native_prompt_retired",prompt_id=prompt_id)
