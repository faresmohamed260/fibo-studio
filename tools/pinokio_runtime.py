"""Launch the owned Studio app from Pinokio's daemon, with a private worker."""
import asyncio
import json
import os
from pathlib import Path
import re
import socket
import sys
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"tools"))
from payload_integrity import APP,READY,release,digest_manifest,owned,verified,ordinary,write_atomic
URL_PREFIX="PINOKIO_STUDIO_READY"

def verify_launch_inputs():
    manifest,static=release()
    proof=json.loads(ordinary(READY).read_text(encoding="utf-8"))
    if (proof.get("format")!="studio-pinokio-ready-v1" or
        proof.get("manifest_sha256")!=digest_manifest(manifest) or
        proof.get("dependencies",{}).get("complete") is not True):
        raise ValueError("This release has not completed installation. Run Repair.")
    for name,pin in static.items():
        if not verified(owned(APP,name),pin):raise ValueError("Studio app file changed. Run Repair.")
    if Path(sys.executable).resolve()!=owned(APP,"runtime/studio-venv/Scripts/python.exe"):
        raise ValueError("Launch with Studio's pinned environment.")


def requested_editor_port(root=ROOT):
    """Optional owner-local stable editor port; public default remains dynamic."""
    config=owned(root,"local-launch.json")
    if not config.exists():
        return 0
    if not config.is_file() or config.stat().st_size > 4096:
        raise ValueError("Invalid local launch configuration.")
    value=json.loads(config.read_text(encoding="utf-8-sig"))
    if not isinstance(value,dict) or set(value)!={"editor_port"}:
        raise ValueError("Local launch configuration must contain only editor_port.")
    port=value["editor_port"]
    if type(port) is not int or not 1024<=port<=65535:
        raise ValueError("Choose an unprivileged local editor port.")
    return port


def bind_editor(listener,root=ROOT):
    # Reserve only the requested loopback address. An occupied explicit port is
    # a visible launch error; never kill a different service or silently relocate.
    listener.bind(("127.0.0.1",requested_editor_port(root)))

async def serve_pinokio(listener,network,studio,serve,control):
    from aiohttp import ClientSession,ClientTimeout
    started=asyncio.Event()
    task=asyncio.create_task(serve(studio.app,network,control=control,
                                   begin_stop=studio.begin_stop,listener=listener,on_ready=started.set))
    readiness=asyncio.create_task(started.wait())
    try:
        done,_=await asyncio.wait((task,readiness),timeout=30,return_when=asyncio.FIRST_COMPLETED)
        if task in done:
            task.result()
            raise RuntimeError("Studio stopped before startup.")
        if readiness not in done:raise TimeoutError("Studio editor did not start.")
        url=f"http://127.0.0.1:{network.port}"
        async with ClientSession(trust_env=False,timeout=ClientTimeout(total=5)) as session:
            async with session.get(url+"/health",allow_redirects=False) as response:
                if response.status!=200 or (await response.json()).get("editor_ready") is not True:
                    raise RuntimeError("Studio editor readiness failed.")
        print(f"{URL_PREFIX} {url}/",flush=True)
        await task
    finally:
        readiness.cancel()
        if not task.done():task.cancel()
        await asyncio.gather(task,readiness,return_exceptions=True)

def start():
    sys.path.insert(0,str(APP/"tools"))
    from first_run_setup_session import setup_lock
    with setup_lock(APP):
        verify_launch_inputs()
        from studio_runtime import verify
        verify()
        sys.path.insert(0,str(APP/"src"))
        import paths
        from comfy_backend import configure_pinokio_worker
        from studio_logging import configure,event
        # Reserve the editor port through actual listener start and select an
        # independent worker port. Worker challenge validates its ownership.
        with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as listener, socket.socket(socket.AF_INET,socket.SOCK_STREAM) as worker:
            bind_editor(listener);worker.bind(("127.0.0.1",0))
            editor_port=listener.getsockname()[1];worker_port=worker.getsockname()[1]
            configure_pinokio_worker(worker_port)
            worker.close()
            import studio_app
            from studio_network import LocalNetwork,serve
            from studio_stop import StopControl
            studio_app.STUDIO_PORT=editor_port
            for folder in (paths.UPLOADS,paths.OUTPUTS):folder.mkdir(parents=True,exist_ok=True)
            configure()
            network=LocalNetwork(editor_port)
            studio=studio_app.Studio(network=network)
            listener.listen(socket.SOMAXCONN)
            listener.setblocking(False)
            try:
                asyncio.run(serve_pinokio(listener,network,studio,serve,StopControl(paths.RUNTIME/"control")))
            except KeyboardInterrupt:pass
            finally:event("studio_stopped")

def stop():
    # Signal only the exact app-owned control token; never kill a PID by name.
    control=owned(APP,"runtime/control")
    manifest=owned(control,"studio-stop.json")
    if not manifest.exists():return
    value=json.loads(manifest.read_text(encoding="ascii"))
    token=value.get("token")
    if not isinstance(token,str) or not re.fullmatch("[a-f0-9]{32}",token):
        raise ValueError("Studio stop control is invalid")
    write_atomic(owned(control,f"studio-stop-{token}.request"),b"stop\n")
    for _ in range(150):
        if not manifest.exists():return
        time.sleep(.2)
    raise TimeoutError("Studio has not confirmed shutdown yet.")

if __name__=="__main__":
    try:
        if sys.argv[1:]==["start"]:start()
        elif sys.argv[1:]==["stop"]:stop()
        else:raise ValueError("Invalid Studio action")
    except Exception as failure:
        print("Error: "+str(failure),file=sys.stderr,flush=True);raise SystemExit(1)
