"""Verify the real managed editor in a private loopback process; no AI jobs."""
from contextlib import contextmanager
import json
from hmac import compare_digest
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory as _TemporaryDirectory
import time
from uuid import uuid4

from first_run_studio_probe import StudioProbe


def retry_probe_cleanup(cleanup, *, seconds=20):
    """Only retry Windows sharing violations; never treat an undeleted tree as success."""
    deadline = time.monotonic() + seconds
    while True:
        try:
            return cleanup()
        except PermissionError as error:
            if getattr(error, "winerror", None) not in (32, 33) or time.monotonic() >= deadline:
                raise
            time.sleep(min(.25, max(0, deadline - time.monotonic())))


class TemporaryDirectory(_TemporaryDirectory):
    def cleanup(self):
        retry_probe_cleanup(super().cleanup)


def _serve(directory, challenge, *, start_worker=False):
    if not re.fullmatch(r"[0-9a-f]{32}", challenge):
        raise ValueError("Invalid setup verification challenge.")
    import asyncio
    from studio_runtime import ROOT, verify
    verify()
    sys.path.insert(0, str(ROOT / "src"))
    import paths
    owned = paths.configure_setup_probe(directory)
    if start_worker:
        # Configure the worker location before importing any module that
        # captures its URL. A Windows PID check covers the handoff race.
        from comfy_backend import configure_disposable_worker
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as worker:
            worker.bind(("127.0.0.1", 0))
            configure_disposable_worker(worker.getsockname()[1])
    from studio_logging import configure
    from studio_network import LocalNetwork, serve
    from studio_stop import StopControl
    import studio_app

    for path in (paths.UPLOADS, paths.OUTPUTS):
        path.mkdir(parents=True, exist_ok=True)
    configure()
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        studio_app.STUDIO_PORT = port
        network = LocalNetwork(port, path=paths.CONFIG / "studio-settings.json")
        editor = studio_app.Studio(network=network, start_worker=start_worker)

        if start_worker:
            from aiohttp import ClientError, ClientSession, ClientTimeout, web
            from comfy_backend import BASE
            from first_run_gpu_proof import worker_selected_cuda

            async def selected_device(_request):
                # Only the disposable editor has this route. Do not contact
                # another process if the worker failed to bind its port.
                if not editor.backend.listener_owned():
                    return web.json_response({"cuda_selected": False})
                try:
                    async with ClientSession(trust_env=False, timeout=ClientTimeout(total=2)) as client:
                        async with client.get(BASE + "/system_stats", allow_redirects=False) as response:
                            if response.status != 200:
                                return web.json_response({"cuda_selected": False})
                            body = bytearray()
                            async for chunk in response.content.iter_chunked(4096):
                                body.extend(chunk)
                                if len(body) > 16384:
                                    return web.json_response({"cuda_selected": False})
                    cuda = worker_selected_cuda(json.loads(body)) and editor.backend.listener_owned()
                except (ClientError, OSError, ValueError, TimeoutError):
                    cuda = False
                return web.json_response({"cuda_selected": cuda})

            editor.app.router.add_get("/__setup/device", selected_device)

        class EditorStop(StopControl):
            def publish(self):
                super().publish()
                pending = owned / "ready.tmp"
                pending.write_text(json.dumps({"pid": self.pid, "port": port, "token": self.token,
                                               "challenge": challenge}),
                                   encoding="ascii")
                pending.replace(owned / "ready.json")

        asyncio.run(serve(editor.app, network, control=EditorStop(owned / "control"),
                          begin_stop=editor.begin_stop, listener=listener))


def verification_target(install_root):
    """Select only the explicitly installed, marked copy, not the bootstrap."""
    from first_run_flow import _destination
    root = Path(install_root).resolve(strict=True)
    marker = _destination(root, "runtime/managed-install")
    python = _destination(root, "runtime/studio-venv/Scripts/python.exe")
    entry = _destination(root, "tools/first_run_editor_process.py")
    if (not marker.is_file() or marker.stat().st_size != len(b"fibo-managed-v1\n") or
            marker.read_bytes() != b"fibo-managed-v1\n" or not python.is_file() or not entry.is_file()):
        raise ValueError("Run Repair to restore verification for this Studio installation.")
    return root, python, entry, marker.parent


@contextmanager
def isolated_editor(install_root, *, wait_seconds=30, start_worker=False):
    """Only probe a child we started, and always dispose its project data."""
    root, python, entry, runtime = verification_target(install_root)
    with TemporaryDirectory(prefix=".fibo-setup-probe-", dir=runtime) as scratch:
        data = Path(scratch).resolve(strict=True)
        if start_worker:
            from first_run_node_install import install_probe_nodes
            install_probe_nodes(root, data)
        challenge = uuid4().hex
        argv = [str(python), "-I", "-B", "-c",
                "import runpy,sys; sys.path.insert(0,sys.argv[1]); sys.argv=sys.argv[2:]; "
                "runpy.run_path(sys.argv[0],run_name='__main__')", str(entry.parent),
                str(entry), "--serve-ai" if start_worker else "--serve", str(data), challenge]
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        child = subprocess.Popen(argv, cwd=root, stdin=subprocess.DEVNULL,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 creationflags=flags)
        token = None
        try:
            deadline = time.monotonic() + wait_seconds
            while time.monotonic() < deadline:
                if child.poll() is not None:
                    raise RuntimeError("The disposable Studio verification editor did not start.")
                try:
                    ready = json.loads((data / "ready.json").read_text(encoding="ascii"))
                    pid, port, candidate = ready["pid"], ready["port"], ready["token"]
                    # The Windows venv launcher starts a separate Python PID.
                    # Bind the readiness record to this invocation, not the redirector PID.
                    if (type(pid) is not int or pid <= 0 or
                            not compare_digest(ready["challenge"], challenge) or
                            not re.fullmatch(r"[0-9a-f]{32}", candidate)):
                        raise ValueError("The editor readiness record was not from the setup child.")
                    probe = StudioProbe(port)
                    token = candidate
                    break
                except FileNotFoundError:
                    time.sleep(.15)
            else:
                raise TimeoutError("Studio verification editor never became ready.")
            yield probe
        finally:
            if child.poll() is None:
                try:
                    if token is not None:
                        (data / "control" / ("studio-stop-" + token + ".request")).touch()
                        try:
                            child.wait(timeout=15)
                        except subprocess.TimeoutExpired:
                            # Fall through to the owned process-tree stop below.
                            pass
                finally:
                    if child.poll() is None:
                        if os.name == "nt":
                            taskkill = Path(os.environ.get("SystemRoot", r"C:\Windows")) / "System32/taskkill.exe"
                            subprocess.run([str(taskkill), "/PID", str(child.pid), "/T", "/F"],
                                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                           timeout=8, creationflags=flags)
                        if child.poll() is None:
                            child.kill()
                        child.wait(timeout=8)


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[1] not in ("--serve", "--serve-ai"):
        raise SystemExit("This entry point only serves the setup-owned verification editor.")
    _serve(sys.argv[2], sys.argv[3], start_worker=sys.argv[1] == '--serve-ai')
