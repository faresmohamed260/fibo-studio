"""Owned, disposable ComfyUI inputs. Persistent Studio media is never reaped here."""
import logging
import re
import time
from pathlib import Path

from studio_logging import event
OWNED = re.compile(r"fibo-stage-[a-f0-9]{32}-[1-9][0-9]*\.png")
GRACE_SECONDS = 120

def redirected(path):
    return path.is_symlink() or getattr(path, "is_junction", lambda: False)()

def idle_queue(queue):
    return isinstance(queue, dict) and queue.get("queue_running") == [] and queue.get("queue_pending") == []

class StagedInputs:
    def __init__(self, folder, job):
        self.folder = Path(folder)
        if not re.fullmatch(r"[a-f0-9]{32}", job):
            raise ValueError("Invalid staged input job ID")
        if redirected(self.folder):
            raise OSError("ComfyUI input directory must not be redirected")
        self.job = job
        self.files = []
        self.submitting = False

    def save(self, image):
        path = self.folder / f"fibo-stage-{self.job}-{len(self.files) + 1}.png"
        with path.open("xb") as output:
            self.files.append(path)
            image.save(output, "PNG")
        return path.name

    def finish(self, completed):
        if completed or not self.submitting:
            for file in self.files:
                try:
                    file.unlink(missing_ok=True)
                except OSError as exc:
                    event("staged_input_remove_deferred", logging.WARNING, error=exc)

def reap_staged_inputs(folder, read_queue, *, now=None, grace=GRACE_SECONDS):
    """Run only while Studio holds its inference lock and owns the private worker."""
    root = Path(folder)
    if not root.is_dir() or redirected(root):
        return 0
    latest = (time.time() if now is None else now) - grace
    expendable = {}
    for file in root.iterdir():
        if not OWNED.fullmatch(file.name) or redirected(file) or not file.is_file():
            continue
        try:
            stamped = file.stat()
        except FileNotFoundError:
            continue
        if stamped.st_mtime <= latest:
            expendable[file] = stamped
    if not expendable or not idle_queue(read_queue()):
        return 0
    count = 0
    for file, old in expendable.items():
        try:
            if redirected(file):
                continue
            current = file.stat()
            if (current.st_ino, current.st_size, current.st_mtime_ns) != (old.st_ino, old.st_size, old.st_mtime_ns):
                continue
            file.unlink()
            count += 1
        except FileNotFoundError:
            pass
        except OSError as exc:
            event("staged_input_reap_failed", logging.WARNING, error=exc)
    return count

