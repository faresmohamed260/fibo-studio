"""Keep the SAM engine and GPU packages outside Studio's pinned core process."""
import base64
import json
import os
from pathlib import Path
from queue import Empty, Queue
import subprocess
import sys
from threading import RLock, Thread

from PIL import Image

from paths import AI_PYTHON, LOGS
from segmentation import CHECKPOINT, Segmenter

PYTHON = AI_PYTHON


class SelectionWorker:
    """Private pipe, no listener; cache the same image and embedding between clicks."""
    def __init__(self, python=PYTHON):
        self.python = python
        self.process = None
        self.gpu_resident = False
        self.key = None
        self.lock = RLock()

    @property
    def unavailable_reason(self):
        if not CHECKPOINT.is_file():
            return "The Smart Selection model is missing."
        if not self.python.is_file():
            return "The Smart Selection runtime is missing."
        site = self.python.parent.parent / "Lib" / "site-packages"
        if not all((site / name / "__init__.py").is_file() for name in ("torch", "sam2")):
            return "The Smart Selection GPU dependencies are missing."
        return None

    @property
    def ready(self):
        return self.unavailable_reason is None

    def _start(self):
        if self.process and self.process.poll() is None:
            return
        problem = self.unavailable_reason
        if problem:
            raise ValueError(problem)
        LOGS.mkdir(parents=True, exist_ok=True)
        replies = self.replies = Queue()
        with (LOGS / "selection-worker.log").open("w", encoding="utf-8") as diagnostics:
            child = self.process = subprocess.Popen(
                [str(self.python), "-E", "-s", "-B", "-u", str(Path(__file__).resolve())],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=diagnostics,
                cwd=Path(__file__).resolve().parent,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        def read():
            try:
                for line in child.stdout:
                    replies.put(json.loads(line))
            except (OSError, ValueError):
                pass
            finally:
                replies.put(None)
        Thread(target=read, daemon=True, name="sam-replies").start()
        self.key = None
        self.gpu_resident = False

    def _command(self, operation, **values):
        child = self.process
        try:
            child.stdin.write(json.dumps({"op": operation, **values}, separators=(",", ":")).encode() + b"\n")
            child.stdin.flush()
            reply = self.replies.get(timeout=45 if operation == "select" else 4)
            if not isinstance(reply, dict):
                raise OSError("Selection worker closed the connection.")
        except (OSError, Empty, ValueError) as exc:
            self.stop()
            raise ValueError("Smart Selection could not finish. Try again.") from exc
        self.gpu_resident = reply["resident"]
        if "error" in reply:
            raise ValueError(reply["error"])
        return reply

    def select(self, key, image, prompt):
        with self.lock:
            self._start()
            input_image = {}
            if key != self.key:
                rgb = image.convert("RGB")
                input_image = {"raw": base64.b64encode(rgb.tobytes()).decode("ascii"), "size": rgb.size}
            reply = self._command("select", key=key, prompt=prompt, **input_image)
            self.key = key
            return base64.b64decode(reply["mask"]), reply["stats"]

    def release_gpu(self):
        with self.lock:
            if self.gpu_resident and self.process and self.process.poll() is None:
                self._command("release")

    def expire_embedding(self):
        with self.lock:
            if self.process and self.process.poll() is None:
                self._command("expire")

    def stop(self):
        child = self.process
        self.process = None
        self.gpu_resident = False
        self.key = None
        if child and child.poll() is None:
            # If a request is stuck in a write, let its reader unwind when the worker exits.
            if self.lock.acquire(blocking=False):
                try:
                    child.stdin.close()
                except OSError:
                    pass
                finally:
                    self.lock.release()
            try:
                child.wait(timeout=1)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait(timeout=1)


def main():
    # Model libraries can print diagnostics; keep protocol stdout exclusive.
    protocol = sys.stdout
    sys.stdout = sys.stderr
    engine, frame, current = Segmenter(), None, None
    for line in sys.stdin.buffer:
        reply = {}
        try:
            data = json.loads(line)
            operation = data["op"]
            if operation == "select":
                if "raw" in data:
                    frame = Image.frombytes("RGB", tuple(data["size"]), base64.b64decode(data["raw"]))
                    current = data["key"]
                if frame is None or current != data["key"]:
                    raise ValueError("Selection input is no longer available.")
                pixels, stats = engine.select(current, frame, data["prompt"])
                reply.update(mask=base64.b64encode(pixels).decode("ascii"), stats=stats)
            elif operation == "release":
                engine.release_gpu()
            elif operation == "expire":
                engine.expire_embedding()
        except ValueError as exc:
            reply["error"] = str(exc)
        except Exception as exc:
            print(type(exc).__name__, file=sys.stderr)
            reply["error"] = "Smart Selection failed. See Studio diagnostics."
        reply["resident"] = engine.gpu_resident
        print(json.dumps(reply, separators=(",", ":")), file=protocol, flush=True)


if __name__ == "__main__":
    main()
