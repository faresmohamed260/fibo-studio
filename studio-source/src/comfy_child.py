"""Start ComfyUI with a private control pipe for cooperative exit."""
import _thread
import asyncio
import json
import os
import re
from pathlib import Path
import runpy
import signal
import sys
from threading import Thread
import time


def wait_for_parent_stop():
    if sys.platform != "win32":
        sys.stdin.buffer.readline()
        return
    # A blocking CRT stdin read can stall native imports on Windows.
    import ctypes
    import msvcrt
    from ctypes import wintypes

    peek = ctypes.WinDLL("kernel32", use_last_error=True).PeekNamedPipe
    peek.argtypes = (
        wintypes.HANDLE, wintypes.LPVOID, wintypes.DWORD,
        wintypes.LPDWORD, wintypes.LPDWORD, wintypes.LPDWORD,
    )
    peek.restype = wintypes.BOOL
    handle = msvcrt.get_osfhandle(sys.stdin.fileno())
    available = wintypes.DWORD()
    while True:
        if not peek(handle, None, 0, None, ctypes.byref(available), None):
            error = ctypes.get_last_error()
            if error not in (109, 232, 233):  # Broken, closing, or disconnected pipe.
                raise ctypes.WinError(error)
            return
        if available.value:
            return
        time.sleep(0.1)


def watch_parent(event_loop):
    wait_for_parent_stop()
    loop = event_loop()
    if loop is not None:
        try:
            # Wake Windows' event-loop wait, rather than only posting SIGINT.
            loop.call_soon_threadsafe(signal.raise_signal, signal.SIGINT)
            return
        except RuntimeError:  # The loop has already closed.
            pass
    _thread.interrupt_main(signal.SIGINT)


def main():
    marker = os.environ.pop("FIBO_SETUP_WORKER_RECORD", None)
    challenge = os.environ.pop("FIBO_SETUP_WORKER_CHALLENGE", None)
    if marker or challenge:
        if not marker or not re.fullmatch(r"[0-9a-f]{32}", challenge or ""):
            raise ValueError("Invalid setup worker identity request.")
        path = Path(marker)
        if path.parent != Path.cwd() or path.name != "worker-identity.json":
            raise ValueError("Worker identity belongs in its disposable runtime.")
        pending = path.with_suffix(".tmp")
        pending.write_text(json.dumps({"pid": os.getpid(), "challenge": challenge}), encoding="ascii")
        pending.replace(path)
    engine = Path(sys.argv[1]).resolve()
    sys.argv = [str(engine), *sys.argv[2:]]
    sys.path.insert(0, str(engine.parent))
    # The node can be inside the installed or the disposable ComfyUI base.
    # Use this managed app's own verified VGL copy, not the node's ancestors.
    app_runtime = Path(__file__).resolve().parent.parent / "runtime"
    if (app_runtime / "managed-install").is_file():
        sys.path.insert(0, str(app_runtime / "vgl_vendor"))
    loop = None
    set_event_loop = asyncio.set_event_loop

    def remember_event_loop(value):
        nonlocal loop
        set_event_loop(value)
        loop = value

    if sys.platform == "win32":
        asyncio.set_event_loop = remember_event_loop
    try:
        Thread(target=watch_parent, args=(lambda: loop,), name="studio-stop-pipe", daemon=True).start()
        runpy.run_path(str(engine), run_name="__main__")
    except KeyboardInterrupt:
        pass
    finally:
        asyncio.set_event_loop = set_event_loop


if __name__ == "__main__":
    main()

