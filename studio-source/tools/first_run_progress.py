"""Short-lived setup status and cancellation, independent of the user install."""
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path
import time
from uuid import uuid4

_session = ContextVar("first_run_progress", default=None)


class PauseSetup(RuntimeError):
    pass


class Progress:
    def __init__(self, directory):
        self.root = Path(directory).resolve(strict=True)
        self.status = self.root / "status.txt"
        self.stop = self.root / "pause"
        self.stage = None
        self.next_update = 0

    def update(self, stage, index, count, done, size):
        now = time.monotonic()
        state = stage, index, count
        if state == self.stage and now < self.next_update and done != size:
            return
        self.stage, self.next_update = state, now + .3
        temp = self.root / (uuid4().hex + ".tmp")
        try:
            temp.write_text(f"{stage}\n{index}\n{count}\n{done}\n{size}\n", encoding="ascii")
            temp.replace(self.status)
        except OSError:
            # A status window read must not interrupt a verified download.
            pass
        finally:
            try:
                temp.unlink(missing_ok=True)
            except OSError:
                pass


@contextmanager
def progress_session(directory=None):
    signal = Progress(directory) if directory is not None else None
    token = _session.set(signal)
    try:
        yield
    finally:
        _session.reset(token)


def report(stage, index=0, count=0, done=0, size=0):
    progress = _session.get()
    if progress is not None:
        progress.update(stage, index, count, done, size)


def report_bytes(done, size):
    progress = _session.get()
    if progress is not None and progress.stage is not None and progress.stage[0] == "download":
        report(*progress.stage, done, size)


def check_pause():
    progress = _session.get()
    if progress is not None and progress.stop.is_file():
        raise PauseSetup("Setup paused. Run Resume to continue with the verified downloads.")
