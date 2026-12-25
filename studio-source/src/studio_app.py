import sys
"""Serve FIBO Studio and route image edits to the local ComfyUI backend."""
import asyncio
import base64
import io
from ipaddress import ip_address
import json
import os
import logging
import time
import random
import re
import shutil
import uuid
import zipfile
from pathlib import Path
from threading import Event

from aiohttp import ClientError, ClientSession, ClientTimeout, WSMsgType, web
from PIL import Image, ImageOps, ImageFilter, ImageChops

from comfy_backend import refine_background_alpha, validate_background_settings, BG_WEIGHTS, BASE, IDLE_CLEANUP_SECONDS, ComfyBackend, ComfyError, RenderCancelled, TURBO_WEIGHTS, VGL_MODEL

import gemini_vgl
from gemini_settings import GeminiSettings
from studio_network import ACCESS, LocalNetwork, serve
from studio_logging import configure as configure_logging, event, request_events
import outpainting
import segmentation
import mask_feather
import kandinsky_backend
from asset_library import AssetStore, AssetAPI
from workspace_media import input_path, private_folder, publish, publish_alias, result_path, result_target, workspace_source, publish_output, advance_output, retain_history, request_media_names, prepare_workspace_media,publish_public_upload
from project_store import ProjectStore
from project_api import ProjectAPI, project_errors
from studio_workspace_store import StudioWorkspaceStore
from studio_render_journal import RenderJournal
from media_catalog import media_file_response,pin_path
from studio_render_queue import RenderQueue, without_removed_controls
from pixel_policy import MODERN, GENERATE, UPSCALE, MAX_UPLOAD_BYTES, checked_image, image_size, upload_limit_message, PixelLimitError

from paths import DATA, RUNTIME, WEB as UPSTREAM, UPLOADS, OUTPUTS, PROJECTS
from studio_stop import StopControl
from studio_readiness import StudioReadiness
from selection_worker import SelectionWorker
HISTORY = OUTPUTS / ".studio-history"
STUDIO_PORT = 7865
MAX_SEED = 2**31 - 1

@web.middleware
async def local_only(request, handler):
    host = request.host.lower()
    peer = ip_address(request.remote or "0.0.0.0")
    socket_address = request.transport.get_extra_info("sockname") if request.transport else None
    local = ip_address(socket_address[0]) if socket_address else None
    network = request.app.get(ACCESS)
    loopback = (local is not None and local.is_loopback and peer.is_loopback
                and host in {f"127.0.0.1:{STUDIO_PORT}", f"localhost:{STUDIO_PORT}"})
    lan = network is not None and network.accepts(host, local, peer)
    if not (loopback or lan):
        return web.json_response({"error": "Open Studio on its host or from its allowed local network."}, status=403)
    cross_site_resource = (request.headers.get("Sec-Fetch-Site") == "cross-site"
                           and request.headers.get("Sec-Fetch-Mode") != "navigate")
    if request.headers.get("Origin") not in {None, f"http://{host}"} or cross_site_resource:
        return web.json_response({"error": "Open the Studio at its local address directly."}, status=403)
    return await handler(request)

def seed_from(data):
    if data.get("randomize"):
        return random.randint(1, MAX_SEED)
    return max(1, min(int(float(data.get("seed", 42))), MAX_SEED))

def preview_id_from(data):
    value = data.get("preview_id")
    if value is not None and (not isinstance(value, str) or not re.fullmatch(r"[0-9a-f]{32}", value)):
        raise ValueError("Invalid render preview ID.")
    return value

def steps_from(data):
    steps = int(float(data.get("steps", 4)))
    if not 1 <= steps <= 8:
        raise ValueError("Steps must be between 1 and 8.")
    return steps

def _render_pixel_preflight(data, operation):
    # Validate dimensions from trusted upload headers, not caller metadata;
    # immutable uploads are rechecked in operation handlers before decoding.
    def size(name, label, *, partial_batch=False):
        if not isinstance(name,str) or not re.fullmatch(r"[a-f0-9]{32}\.png",name):
            return None  # existing request validation owns missing/invalid identifiers
        path=input_path(UPLOADS,name)
        if not path.is_file():return None
        try:return image_size(path, MODERN, label)
        except PixelLimitError:raise  # Known excessive dimensions invalidate admission.
        except (OSError, ValueError):
            if not partial_batch:raise
            # An unreadable member retains the existing per-image partial-error contract.
            # The actual handler will report it while processing valid siblings.
            return None
    if operation=="generate":
        GENERATE.validate(data.get("width",1024),data.get("height",1024),"Generate output")
        if data.get("inspiration"):size(data["inspiration"],"Reference image")
    elif operation=="edit":
        source=size(data.get("source"),"Edit source")
        for key in ("ref2","ref3","ref4","mask"):
            if data.get(key):size(data[key],"Mask" if key=="mask" else "Reference image")
        if source is not None and data.get("outpaint") is not None:
            outpainting.geometry(source,data["outpaint"])
    elif operation in ("background","upscale"):
        sources=data.get("sources",[data.get("source")])
        if isinstance(sources,list) and 1<=len(sources)<=32:
            factor=None
            if operation=="upscale":
                factor=kandinsky_backend.validate_settings(data.get("settings",{}))["upscale_factor"]
            for name in sources:
                dims=size(name,"Upscale source" if factor else "Background source",partial_batch=True)
                if dims and factor:UPSCALE.validate(dims[0]*factor,dims[1]*factor,"Upscale output")

async def render_pixel_preflight(data, operation):
    await asyncio.to_thread(_render_pixel_preflight,data,operation)

class Studio:
    def __init__(self, *, project_root=None, network=None, start_worker=True):
        self.backend = ComfyBackend()
        self.segmenter = SelectionWorker()
        self.edit_lock = segmentation.GPUAccessLock(self.segmenter)
        self.readiness = StudioReadiness()
        self.preview_sockets = {}
        self.history_lock = asyncio.Lock()
        self.app = web.Application(client_max_size=30 * 1024 * 1024, middlewares=[request_events, local_only, project_errors])
        (network or LocalNetwork(STUDIO_PORT)).register(self.app)
        self.app.add_routes([
            web.get("/", self.index),
            web.get("/studio-app.8af3266cf0419f90.mjs", self.app_module),
            web.get(r"/{bundle:studio-app\.[a-f0-9]{64}\.mjs}", self.app_module),
            web.get("/health", self.health),
            web.post("/gradio_api/upload", self.upload),
            web.post("/local/project-media/mask", self.upload_mask),
            web.post("/local/vgl", self.vgl),
            web.post("/local/segment", self.segment),
            web.post("/local/background-removal", self.background_removal),
            web.post("/local/upscale", self.background_removal),
            web.post(r"/local/history/{run_id:[0-9a-f]{32}}/refine", self.refine_background),
            web.post(r"/local/history/{run_id:[0-9a-f]{32}}/compose-background", self.compose_background),
            web.post("/local/upscale/prepare", self.prepare_upscale),
            web.post(r"/local/history/{run_id:[0-9a-f]{32}}/correct/{index:\d+}", self.correct_background),
            web.post(r"/local/{mode:edit|generate}", self.submit_render),
            web.get(r"/local/render/{job_id:[0-9a-f]{32}}", self.render_status),
            web.get("/local/queue", self.queue_status),
            web.get(r"/local/upload/{name:[0-9a-f]{32}\.png}", self.draft_upload),
            web.post("/local/cancel/{job_id}", self.cancel_render),
            web.get("/local/preview/{client_id}", self.preview),
            web.get("/local/history", self.history),
            web.delete(r"/local/history/{run_id:[0-9a-f]{32}}/entry/{filename}", self.delete_history_image),
            web.get(r"/local/history/{run_id:[0-9a-f]{32}}/{asset}/{index:\d+}", self.history_image),
            web.get(r"/local/history/{run_id:[0-9a-f]{32}}/input/{slot}", self.history_input),
            web.post(r"/local/history/{run_id:[0-9a-f]{32}}/source/{index:\d+}", self.promote_history_source),
            web.get(r"/local/history/{run_id:[0-9a-f]{32}}/zip", self.history_zip),
            web.static("/example_images", UPSTREAM / "example_images"),
        ])
        GeminiSettings(STUDIO_PORT).register(self.app)
        self.asset_history_root = HISTORY
        self.asset_store = AssetStore(DATA / "assets", UPLOADS)
        self.project_store = ProjectStore(project_root if project_root is not None else PROJECTS)
        self.render_journal=RenderJournal(self.project_store)
        self.render_queue = RenderQueue(self.render_journal)
        self.asset_api = AssetAPI(self, self.asset_store, jobs_busy=self.render_queue.busy)
        self.asset_api.register(self.app)
        self.workspace_store = StudioWorkspaceStore(self.project_store, UPLOADS)
        ProjectAPI(self.project_store, workspace_store=self.workspace_store,
                   history_import=self.import_project_history).register(self.app)
        self.app.on_startup.append(self.lock_project_store)
        self.app.on_startup.append(self.recover_render_queue)
        self.app.on_shutdown.append(self.stop_render_queue)
        if start_worker:
            self.app.on_startup.append(self.prewarm)
            self.app.on_cleanup.append(self.cleanup)
        self.app.on_cleanup.append(self.unlock_project_store)

    # Renderer hooks and old test adapters retain the same access while the
    # queue owns the records and handles all public status transitions.
    @property
    def render_records(self):
        return self.render_queue.render_records

    @property
    def render_jobs(self):
        return self.render_queue.render_jobs

    @property
    def render_queue_lock(self):
        return self.render_queue.render_queue_lock

    @property
    def active_history_runs(self):
        return self.render_queue.active_history_runs

    @property
    def stopping(self):
        return self.render_queue.stopping

    async def lock_project_store(self,app):
        from project_maintenance import exclusive
        self._project_guard=exclusive(self.project_store.root)
        self._project_guard.__enter__()

    async def recover_render_queue(self, app):
        from media_catalog import MediaCatalog
        await asyncio.to_thread(MediaCatalog(self.project_store).recover)
        self.render_queue.recover()

    def begin_stop(self):
        self.backend.stopping.set()
        self.render_queue.begin_stop()

    async def stop_render_queue(self, app):
        self.begin_stop()
        await self.render_queue.drain()

    async def unlock_project_store(self,app):
        self._project_guard.__exit__(None,None,None)

    async def prewarm(self, app):
        self.warmup_task = asyncio.create_task(self.warmup())
        self.idle_task = asyncio.create_task(self.idle_monitor())

    async def warmup(self):
        async with self.edit_lock:
            try:
                await asyncio.to_thread(self.backend.start)
                await self.reconcile_staged_inputs()
            except (ComfyError, OSError, ValueError) as error:
                event("worker_warmup_failed", logging.WARNING, error=error)

    async def reconcile_staged_inputs(self):
        count = await asyncio.to_thread(self.backend.reconcile_staged_inputs)
        if count:
            event("staged_inputs_reaped", count=count)

    async def idle_monitor(self):
        await self.warmup_task
        while True:
            try:
                await asyncio.sleep(2)
                if self.edit_lock.locked() or self.render_queue.execution_locked() or self.render_queue.busy():
                    self.backend.last_activity = time.monotonic()
                    self.backend.idle_released = False
                    continue
                async with self.edit_lock.selection():
                    await asyncio.to_thread(self.segmenter.expire_embedding)
                    if await asyncio.to_thread(self.backend.maintain_worker):
                        event("worker_restarted", logging.WARNING)
                    await self.reconcile_staged_inputs()
                    if await asyncio.to_thread(self.backend.release_if_idle):
                        event("worker_idle_memory_released", idle_seconds=IDLE_CLEANUP_SECONDS)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                event("worker_idle_monitor_failed", logging.WARNING, error=exc)

    async def cleanup(self, app):
        self.idle_task.cancel()
        await asyncio.gather(self.idle_task, return_exceptions=True)
        if not self.warmup_task.done():
            self.warmup_task.cancel()
        await asyncio.gather(self.warmup_task, return_exceptions=True)
        await asyncio.gather(asyncio.to_thread(self.backend.stop), asyncio.to_thread(self.segmenter.stop))

    async def index(self, request):
        return web.FileResponse(UPSTREAM / "studio.html", headers={"Cache-Control":"no-cache","X-Content-Type-Options":"nosniff"})

    async def app_module(self, request):
        bundle = request.match_info.get("bundle")
        path = UPSTREAM / (bundle or "studio-app.8af3266cf0419f90.mjs")
        if not path.is_file():
            raise web.HTTPNotFound()
        cache = "private, max-age=31536000, immutable" if bundle else "no-cache"
        return web.FileResponse(path, headers={
            "Cache-Control":cache,
            "Content-Type":"text/javascript; charset=utf-8",
            "X-Content-Type-Options":"nosniff",
        })

    async def health(self, request):
        runtime = await self.readiness.check(self, UPSTREAM, TURBO_WEIGHTS, BG_WEIGHTS)
        return web.json_response({
            "model": "FIBO 2.0 Edit Turbo", "engine": "ComfyUI",
            "idle_timeout_seconds": IDLE_CLEANUP_SECONDS,
            "gpu_cleanup": "native_dynamic_vram_and_idle_unload", "cpu_model_cache": True,
            "gpu_idle": self.backend.idle_released,
            "writer": "Qwen3-VL INT8 ConvRot (local)", "writer_model": "Qwen3-VL-4B INT8 ConvRot",
            "diffusion_checkpoint": TURBO_WEIGHTS.name,
            "text_encoder": "qwen3vl_4b_int8_convrot.safetensors", "vram_headroom_gib": 0,
            "segmentation_gpu_resident": self.segmenter.gpu_resident, **runtime,
        }, headers={"Cache-Control": "no-store"})

    async def segment(self, request):
        try:
            data=await request.json()
            if not isinstance(data,dict): raise ValueError("Invalid segmentation request.")
            segmentation.parse_prompt(data)
            source=data.get("source")
            asset_path=None
            if "project_id" in data or "asset_id" in data:
                from project_store import ProjectError
                pid,aid=data.get("project_id"),data.get("asset_id")
                if source is not None or not isinstance(pid,str) or not re.fullmatch(r"[a-f0-9]{32}",pid) or not isinstance(aid,str) or not re.fullmatch(r"[a-f0-9]{64}",aid):
                    raise ValueError("Invalid project source.")
                try:
                    asset_path=await asyncio.to_thread(self.project_store.asset_path,pid,aid)
                except ProjectError as exc:
                    return web.json_response({"error":str(exc)},status=exc.status)
                source="project:"+pid+":"+aid
            elif not isinstance(source,str) or not re.fullmatch(r"[a-f0-9]{32}\.png",source):
                raise ValueError("Upload a source image first.")
            if not self.segmenter.ready:
                return web.json_response({"error":"SAM 2.1 is not installed."},status=503)
            if self.edit_lock.locked() or self.render_queue.execution_locked():
                return web.json_response({"error":"GPU is busy. Try again when the current render finishes."},status=409)
            async with self.edit_lock.selection():
                if asset_path is None:
                    image=await asyncio.to_thread(self.open_image,source)
                else:
                    def read_asset():
                        with checked_image(asset_path, MODERN, "Selection image") as im:return im.convert("RGB")
                    image=await asyncio.to_thread(read_asset)
                if not self.segmenter.gpu_resident:
                    await asyncio.to_thread(self.backend.yield_gpu_for_selection)
                result,stats=await asyncio.to_thread(self.segmenter.select,source,image,data)
            return web.json_response({"mask":"data:image/png;base64,"+base64.b64encode(result).decode("ascii"),**stats})
        except (ValueError,OSError,Image.DecompressionBombError) as exc:
            return web.json_response({"error":str(exc)},status=400)
        except ComfyError as exc:
            return web.json_response({"error":str(exc)},status=503)
        except Exception as exc:
            event("selection_failed", logging.WARNING, error=exc)
            return web.json_response({"error":"Object selection failed. Check Studio logs."},status=500)

    async def upload_mask(self, request):
        return await self.write_upload(request, "masks")

    async def upload(self, request):
        return await self.write_upload(request, "inputs" if request.query.get("purpose")=="layer" else None)

    async def write_upload(self, request, private_kind):
        try:
            reader = await request.multipart()
            field = await reader.next()
            if field is None or field.name != "files":
                raise ValueError("Choose an image to upload.")
            data = bytearray()
            while chunk := await field.read_chunk():
                data.extend(chunk)
                if len(data) > MAX_UPLOAD_BYTES:
                    raise ValueError(upload_limit_message())
            folder = private_folder(UPLOADS, private_kind) if private_kind else UPLOADS
            folder.mkdir(parents=True, exist_ok=True)
            pending = folder / (uuid.uuid4().hex + ".tmp")
            def save():
                try:
                    with checked_image(io.BytesIO(data), MODERN, "Mask upload" if private_kind=="masks" else "Image upload") as image:
                        image = ImageOps.exif_transpose(image)
                        if private_kind == "masks":
                            image = image.convert("L")
                        image.save(pending, "PNG")
                    if private_kind:
                        return publish_alias(pending, folder, move=True)[0]
                    # Share bytes with workspace references without sharing deletion lifetimes.
                    return publish_public_upload(pending,UPLOADS)
                finally:
                    pending.unlink(missing_ok=True)
            return web.json_response([await asyncio.to_thread(save)])
        except (ValueError, OSError, Image.DecompressionBombError) as error:
            return web.json_response({"error": str(error)}, status=400)

    @staticmethod
    def open_image(name, mode="RGB"):
        if not isinstance(name, str) or not re.fullmatch(r"[a-f0-9]{32}\.png", name):
            raise ValueError("Upload the image first.")
        with checked_image(input_path(UPLOADS, name), MODERN, "Image input") as image:
            return image.convert(mode)

    def inputs(self, data, *, rgba=False):
        if not data.get("source"):
            raise ValueError("Upload a source image first.")
        images = [self.open_image(data[name],"RGBA") for name in ("source", "ref2", "ref3", "ref4") if data.get(name)]
        if not rgba: images=[mask_feather.model_rgb(image) for image in images]
        mask = None
        if data.get("mask"):
            # The mask always applies to source (images[0]); refs are independent guides.
            mask = self.open_image(data["mask"], "L").point(lambda x: 255 if x > 8 else 0)
            mask = mask.resize(images[0].size, Image.Resampling.NEAREST) if mask.getbbox() else None
        return images, mask

    @staticmethod
    def instruction(data):
        instruction = (data.get("instruction") or "").strip()
        if not instruction:
            raise ValueError("Describe the edit.")
        return instruction

    async def prepare_upscale(self, request):
        if not kandinsky_backend.ready():
            return web.json_response({"ok": False}, status=503)
        if self.backend.process is None or self.backend.process.poll() is not None:
            return web.json_response({"ok": True, "sleeping": True})
        try:
            async with ClientSession(timeout=ClientTimeout(total=4)) as session:
                async with session.get(BASE + "/object_info/KandinskyImageSRUpscale") as response:
                    ready = response.ok and "KandinskyImageSRUpscale" in await response.json()
                    return web.json_response({"ok": ready}, status=200 if ready else 503)
        except (ClientError, TimeoutError, ValueError):
            return web.json_response({"ok": False}, status=503)

    async def background_removal(self, request):
        upscale = request.path == "/local/upscale"
        return await self.submit_render(request, operation='upscale' if upscale else 'background',
                                        handler=lambda data: self.process_background(data, is_upscale=upscale))

    async def process_background(self, data, *, is_upscale):
        try:
            settings = (kandinsky_backend.validate_settings if is_upscale else validate_background_settings)(data.get("settings", {}))
            if is_upscale and not kandinsky_backend.ready():
                return web.json_response({"error": "Kandinsky Q8 is still being installed."}, status=503)
            sources = data.get("sources", [data.get("source")])
            if not isinstance(sources, list) or not 1 <= len(sources) <= 32:
                raise ValueError("Choose 1 to 32 source images.")
            if any(not isinstance(name, str) or not re.fullmatch(r"[a-f0-9]{32}\.png", name) for name in sources):
                raise ValueError("Upload all source images first.")
            if any(not input_path(UPLOADS, name).is_file() for name in sources):
                raise ValueError("One or more source uploads are missing.")
            run_id = data.get('job_id') or uuid.uuid4().hex
            if not isinstance(run_id,str) or not re.fullmatch(r'[0-9a-f]{32}',run_id): raise ValueError('Invalid job id.')
            if self.render_queue.executing(run_id) or (HISTORY/(run_id+'.json')).exists(): raise ValueError('Job id already used.')
            cancel = self.render_queue.cancel_token(run_id)
            run = {"id": run_id, "mode": "upscale" if is_upscale else "background", "settings": {"sources": sources, **settings}, "images": []}
            results, errors = [], []
            self.render_queue.start_execution(run_id, run_id, cancel)
            try:
                async with self.edit_lock:
                    for index, source in enumerate(sources):
                        if cancel.is_set(): break
                        try:
                            image = await asyncio.to_thread(self.open_image, source, "RGBA")
                            alpha = image.getchannel("A")
                            transparent = alpha.getextrema()[0] < 255
                            if is_upscale:
                                factor=settings["upscale_factor"]
                                UPSCALE.validate(image.width*factor,image.height*factor,"Upscale output")
                                await asyncio.to_thread(self.backend.start)
                            model_input=await asyncio.to_thread(mask_feather.model_rgb,image)
                            result = await asyncio.to_thread(kandinsky_backend.upscale if is_upscale else self.backend.remove_background, model_input, settings, cancel)
                            if is_upscale and transparent:
                                await asyncio.to_thread(mask_feather.restore_alpha, result["path"], alpha)
                            elif not is_upscale:
                                transparent=await asyncio.to_thread(mask_feather.commit_cutout,result["path"],image)
                        except RenderCancelled:
                            break
                        except (ValueError, OSError, ComfyError) as error:
                            errors.append({"index": index, "error": str(error)})
                            continue
                        if cancel.is_set():
                            result["path"].unlink(missing_ok=True)
                            break
                        filename = result["path"].name
                        await asyncio.to_thread(publish_output,result["path"],OUTPUTS,filename,private=(source==data.get("layer_source")),run_id=run_id)
                        run["images"].append({"filename": filename, "seed": None, "settings": {"source": source, **settings, "transparent": transparent}})
                        async with self.history_lock:
                            await asyncio.to_thread(self.save_history, run)
                        results.append({"image_data": f"/local/history/{run_id}/image/{len(results)}",
                                        "filename": filename, "seconds": result["seconds"], "history_id": run_id,
                                        "source_index": index, "transparent": transparent})
                        self.render_queue.checkpoint_image(run_id, results[-1])
            finally:
                self.render_queue.finish_execution(run_id, run_id)
            if cancel.is_set():
                return web.json_response({'images':results,'errors':errors,'cancelled':True})
            if not results:
                return web.json_response({"error": errors[0]["error"] if errors else "No images processed.", "errors": errors}, status=502)
            return web.json_response({**results[0], "images": results, "errors": errors})
        except (ValueError, TypeError, FileNotFoundError, OSError) as error:
            return web.json_response({"error": str(error)}, status=400)

    async def refine_background(self, request):
        try:
            data=await request.json()
            settings=validate_background_settings(data.get("settings", {}))
            async with self.history_lock:
                run=self.history_run(request)
                if run["mode"]!="background" or len(run["images"])!=1:
                    raise ValueError("Expected a single background-removal result.")
                entry=run["images"][0]
                if entry.get("removed"):raise web.HTTPNotFound()
                source=entry.get("settings",{}).get("source")
                base=self.saved_image_path(entry["filename"])
                rid=uuid.uuid4().hex
                filename="background-"+rid+"_00001_.png"
                target=result_target(OUTPUTS, filename)
                def refine():
                    original=self.open_image(source,"RGBA")
                    with checked_image(base, MODERN, "Background matte") as image:
                        alpha=image.convert("RGBA").getchannel("A")
                    if alpha.size!=original.size:raise ValueError("Matte dimensions differ.")
                    original.putalpha(ImageChops.darker(refine_background_alpha(alpha,settings),original.getchannel("A")))
                    tmp=target.with_suffix(".tmp")
                    try:
                        original.save(tmp,"PNG");tmp.replace(target)
                    finally:
                        tmp.unlink(missing_ok=True)
                    return original.size
                started=time.perf_counter()
                await asyncio.to_thread(refine)
                await asyncio.to_thread(publish_output,target,OUTPUTS,filename,private=True,run_id=rid)
                record={"id":rid,"mode":"background","settings":{"sources":[source],**settings},"images":[{"filename":filename,"seed":None,"settings":{"source":source,**settings,"transparent":True}}]}
                await asyncio.to_thread(self.save_history,record)
                return web.json_response({"image_data":f"/local/history/{rid}/image/0","filename":filename,"history_id":rid,"source_index":0,"transparent":True,"seconds":time.perf_counter()-started})
        except (ValueError,TypeError,OSError,AttributeError) as error:
            return web.json_response({"error":str(error)},status=400)

    async def compose_background(self, request):
        """Composite a stored selection without invoking the GPU or changing the cutout."""
        try:
            data=await request.json()
            if not isinstance(data,dict):raise ValueError("Invalid background effect.")
            effect=data.get("effect")
            if effect not in ("blur","replace"):raise ValueError("Choose Blur or Replace.")
            strength=data.get("strength",50)
            if type(strength) not in (int,float) or not 0<=strength<=100:raise ValueError("Invalid blur strength.")
            color=data.get("color","#ffffff")
            if not isinstance(color,str) or not re.fullmatch(r"#[0-9a-fA-F]{6}",color):raise ValueError("Invalid background color.")
            replacement=data.get("replacement")
            if replacement is not None and (not isinstance(replacement,str) or not re.fullmatch(r"[0-9a-f]{32}\.png",replacement)):raise ValueError("Invalid background image.")
            async with self.history_lock:
                run=self.history_run(request)
                if run["mode"]!="background" or len(run["images"])!=1:raise ValueError("Expected one background selection.")
                entry=run["images"][0]
                if entry.get("removed"):raise web.HTTPNotFound()
                source=entry.get("settings",{}).get("source")
                matte_path=self.saved_image_path(entry["filename"])
                rid=uuid.uuid4().hex;filename="background-"+rid+"_00001_.png"
                target=result_target(OUTPUTS, filename)
                settings={"source":source,"effect":effect,"strength":strength,"color":color,"replacement":replacement,"transparent":False}
                def compose():
                    original=self.open_image(source,"RGBA")
                    with checked_image(matte_path, MODERN, "Background matte") as cut:
                        matte=cut.convert("RGBA").getchannel("A")
                    if matte.size!=original.size:raise ValueError("Selection dimensions differ.")
                    foreground=original.copy()
                    foreground.putalpha(ImageChops.darker(matte,original.getchannel("A")))
                    if effect=="blur":
                        radius=strength/100*min(original.size)*0.06
                        backdrop=original.convert("RGB").filter(ImageFilter.GaussianBlur(radius)).convert("RGBA")
                    elif replacement:
                        backdrop=ImageOps.fit(self.open_image(replacement,"RGB"),original.size,method=Image.Resampling.LANCZOS).convert("RGBA")
                    else:
                        backdrop=Image.new("RGBA",original.size,color)
                    backdrop.alpha_composite(foreground)
                    tmp=target.with_suffix(".tmp")
                    try:backdrop.save(tmp,"PNG");tmp.replace(target)
                    finally:
                        tmp.unlink(missing_ok=True)
                await asyncio.to_thread(compose)
                await asyncio.to_thread(publish_output,target,OUTPUTS,filename,private=True,run_id=rid)
                record={"id":rid,"mode":"background","settings":settings,"images":[{"filename":filename,"seed":None,"settings":settings}]}
                await asyncio.to_thread(self.save_history,record)
                return web.json_response({"image_data":f"/local/history/{rid}/image/0","filename":filename,"history_id":rid,"transparent":False})
        except (ValueError,TypeError,OSError,AttributeError) as error:
            return web.json_response({"error":str(error)},status=400)

    async def correct_background(self, request):
        try:
            data = await request.json()
            if not isinstance(data, dict):
                raise ValueError("Invalid mask request.")
            run_id = request.match_info["run_id"]
            index = int(request.match_info["index"])
            async with self.history_lock:
                if self.render_queue.history_active(run_id):
                    return web.json_response({"error": "Wait for this batch to finish."}, status=409)
                run = self.history_run(request)
                if run["mode"] != "background" or index >= len(run["images"]):
                    raise web.HTTPNotFound()
                entry = run["images"][index]
                if entry.get("removed") or data.get("filename") != entry["filename"]:
                    raise web.HTTPNotFound()
                if data.get("revision", "") != entry.get("revision", ""):
                    return web.json_response({"error": "Result changed; reopen the latest image."}, status=409)
                source = (entry.get("settings") or run["settings"]).get("source")
                path = self.saved_image_path(entry["filename"])
                immutable=data.get("immutable") is True
                new_id=uuid.uuid4().hex if immutable else run_id
                new_filename="background-"+new_id+"_00001_.png" if immutable else entry["filename"]
                target=result_target(OUTPUTS,new_filename if immutable else "correction-stage-"+uuid.uuid4().hex+".png")
                def apply():
                    original = self.open_image(source,"RGBA")
                    alpha = self.open_image(data.get("mask"), "L")
                    if original.size != alpha.size:
                        raise ValueError("Mask must match the original image dimensions.")
                    with checked_image(path, MODERN, "Background correction") as old:
                        if old.size != original.size:
                            raise ValueError("Source dimensions differ from the result.")
                    result = original.convert("RGBA")
                    result.putalpha(ImageChops.darker(alpha,original.getchannel("A")))
                    temporary = target.with_suffix(".correcting")
                    try:
                        result.save(temporary, "PNG")
                        temporary.replace(target)
                    finally:
                        temporary.unlink(missing_ok=True)
                await asyncio.to_thread(apply)
                if immutable:
                    await asyncio.to_thread(publish_output,target,OUTPUTS,new_filename,private=True,run_id=new_id)
                    settings={**(entry.get("settings") or run["settings"]),"source":source,"transparent":True}
                    record={"id":new_id,"mode":"background","settings":settings,"images":[{"filename":new_filename,"seed":None,"settings":settings,"corrected":True}]}
                    await asyncio.to_thread(self.save_history,record)
                    return web.json_response({"image_data":f"/local/history/{new_id}/image/0","filename":new_filename,"history_id":new_id,"transparent":True})
                await asyncio.to_thread(advance_output,target,OUTPUTS,entry["filename"],run_id)
                entry["revision"] = uuid.uuid4().hex
                entry["corrected"] = True
                await asyncio.to_thread(self.save_history, run)
                revision = entry["revision"]
                return web.json_response({"revision": revision, "image_data": f"/local/history/{run_id}/image/{index}?v={revision}"})
        except (ValueError, TypeError, OSError) as error:
            return web.json_response({"error": str(error)}, status=400)

    async def vgl(self, request):
        try:
            data = await request.json()
            images, mask = await asyncio.to_thread(self.inputs, data)
            instruction = self.instruction(data)
            writer = gemini_vgl.writer_from(data)
            seed = seed_from(data)
            async with self.edit_lock:
                if writer != "off":
                    result = await asyncio.to_thread(gemini_vgl.write_caption, "edit", instruction, seed, images, mask, backend=self.backend, provider=writer)
                    result.update(seed=seed, vgl_writer=writer)
                else:
                    result = {"json_instruction": instruction, "seed": seed, "seconds": 0, "vgl_writer": "off", "model": None}
            return web.json_response(result)
        except (ValueError, TypeError, FileNotFoundError) as error:
            return web.json_response({"error": str(error)}, status=400)
        except ComfyError as error:
            return web.json_response({"error": str(error)}, status=502)

    @staticmethod
    def image_result(result, seed):
        path = result["path"]
        event("inference_finished", vgl_ms=round(result["vgl_seconds"] * 1000),
              render_ms=round(result["seconds"] * 1000))
        with checked_image(path, MODERN, "Render result") as image:
            transparent=mask_feather.has_transparency(image)
            width,height=image.size
        return {"seed": seed,"transparent":transparent,"width":width,"height":height,
                "json_instruction": result["prompt"], "seconds": result["seconds"],
                "vgl_seconds": result["vgl_seconds"], "total_seconds": result["total_seconds"],
                "filename": path.name, "vgl_writer": result.get("vgl_writer", "qwen"),
                "vgl_model": result.get("vgl_model"),
                **({"regions": result["regions"]} if "regions" in result else {})}

    @staticmethod
    def save_history(run, previous_stat=None):
        HISTORY.mkdir(parents=True, exist_ok=True)
        if (Path(UPLOADS).parent/"projects"/"projects.sqlite3").is_file():retain_history(run,UPLOADS,OUTPUTS)
        destination = HISTORY / (run["id"] + ".json")
        pending = destination.with_suffix(".tmp")
        try:
            pending.write_text(json.dumps(run, ensure_ascii=False), encoding="utf-8")
            if previous_stat is not None:
                os.utime(pending, ns=(previous_stat.st_atime_ns, previous_stat.st_mtime_ns))
            pending.replace(destination)
        finally:
            pending.unlink(missing_ok=True)

    @staticmethod
    def read_history(path):
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None

    def history_run(self, request):
        run = self.read_history(HISTORY / (request.match_info["run_id"] + ".json"))
        if not run:
            raise web.HTTPNotFound()
        return run

    async def import_project_history(self,pid,data):
        from project_store import ProjectError
        async with self.history_lock:
            def copy_asset():
                run=self.read_history(HISTORY/(data["run_id"]+".json"))
                index=data["index"]
                if not run or index>=len(run["images"]) or run["images"][index].get("removed"):raise ProjectError("History image not found.",404)
                filename=run["images"][index]["filename"]
                path=self.saved_image_path(filename)
                if path.stat().st_size>160*1024*1024:raise ProjectError("History image too large.",413)
                asset=self.project_store.add_asset(pid,path.read_bytes(),filename,internal=True)
                return self.project_store.apply(pid,data["expected_revision"],[{"op":"add","id":data["request_id"],"asset_id":asset["id"],"name":filename}],data["request_id"])
            result=await asyncio.to_thread(copy_asset)
        return web.json_response(result,headers={"Cache-Control":"no-store"})

    async def history(self, request):
        def list_runs():
            paths = sorted(HISTORY.glob("*.json"), key=lambda path: path.stat().st_mtime, reverse=True)
            runs = []
            for path in paths:
                run = self.read_history(path)
                if not run:
                    continue
                visible = [
                    {**image, "index": index} for index, image in enumerate(run["images"])
                    if not image.get("removed") and result_path(OUTPUTS, image["filename"]).is_file()
                ]
                if visible:
                    runs.append({**run, "images": visible})
                if len(runs) == 8:
                    break
            return runs
        return web.json_response(await asyncio.to_thread(list_runs))

    async def delete_history_image(self, request):
        run_id = request.match_info["run_id"]
        filename = request.match_info["filename"]
        async with self.history_lock:
            if self.render_queue.history_active(run_id):
                return web.json_response({"error": "Wait for this run to finish."}, status=409)
            run = self.history_run(request)
            image = next((entry for entry in run["images"] if entry["filename"] == filename), None)
            if image is None:
                raise web.HTTPNotFound()
            path = self.history_output_path(filename)
            try:
                if self.asset_api.render_busy():
                    return web.json_response({"error":"Finish or cancel active renders before deleting media."},status=409)
                await self.asset_api.deletion_thread(self.remove_history_output,run,image,path)
            except ValueError as error:
                return web.json_response({"error":str(error)},status=409)
            except OSError as error:
                event("history_delete_failed", logging.WARNING, error=error)
                return web.json_response({"error": "Could not delete the image from disk."}, status=500)
        return web.Response(status=204)

    def remove_history_output(self,run,image,path):
        if image.get("removed"):return
        from workspace_media import catalog_for
        cat=catalog_for(UPLOADS)
        stat=(HISTORY/(run["id"]+".json")).stat()
        image["removed"]=True
        self.save_history(run,stat)
        cat.release_owner("history",run["id"],"output:"+image["filename"])
        if not any(not i.get("removed") for i in run["images"]):
            cat.release_owner("history",run["id"])
        cat.collect()

    @staticmethod
    def history_output_path(filename):
        if not re.fullmatch(r"(?:(?:edit|generate)-[0-9]+-[a-f0-9]{10}|(?:background|upscale)-[a-f0-9]{32})_[0-9]+_\.png", filename):
            raise web.HTTPNotFound()
        return result_path(OUTPUTS, filename)

    def saved_image_path(self, filename):
        path = self.history_output_path(filename)
        if not path.is_file():
            raise web.HTTPNotFound()
        return path

    async def history_image(self, request):
        run = self.history_run(request)
        index = int(request.match_info["index"])
        if index >= len(run["images"]) or run["images"][index].get("removed"):
            raise web.HTTPNotFound()
        path = self.saved_image_path(run["images"][index]["filename"])
        asset = request.match_info["asset"]
        if asset == "image":
            return media_file_response(path)
        if asset != "thumb":
            raise web.HTTPNotFound()

        def make_thumb():
            with checked_image(path, MODERN, "History thumbnail") as image:
                side = min(448, *image.size)
                thumbnail = ImageOps.fit(image, (side, side), Image.Resampling.LANCZOS)
                buffer = io.BytesIO()
                thumbnail.save(buffer, "WEBP", quality=90)
                return buffer.getvalue()
        try:thumbnail=await asyncio.to_thread(make_thumb)
        except PixelLimitError as error:return web.json_response({"error":str(error)},status=400)
        return web.Response(body=thumbnail, content_type="image/webp",
                            headers={"Cache-Control": "private, max-age=86400"})

    async def promote_history_source(self, request):
        """Keep an independent, byte-exact input copy of a completed History image.
        No browser round trip or external upload-size limit applies."""
        async with self.history_lock:
            run = self.history_run(request)
            index = int(request.match_info["index"])
            if index >= len(run["images"]) or run["images"][index].get("removed"):
                raise web.HTTPNotFound()
            filename = run["images"][index]["filename"]
            path = self.saved_image_path(filename)
            name = await asyncio.to_thread(workspace_source, path, UPLOADS)
        return web.json_response({"source": name})

    async def history_input(self, request):
        run = self.history_run(request)
        slot = request.match_info["slot"]
        if run["mode"] != "edit" or slot not in {"source", "ref2", "ref3", "ref4", "mask"}:
            raise web.HTTPNotFound()
        name = run["settings"].get(slot)
        if not isinstance(name, str) or not re.fullmatch(r"[a-f0-9]{32}\.png", name):
            raise web.HTTPNotFound()
        path = input_path(UPLOADS, name)
        if not path.is_file():
            raise web.HTTPNotFound()
        return media_file_response(path)

    async def history_zip(self, request):
        run = self.history_run(request)
        def archive():
            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, "w") as bundle:
                for image in run["images"]:
                    if image.get("removed"):
                        continue
                    path = self.saved_image_path(image["filename"])
                    with pin_path(path):bundle.write(path,image["filename"])
            return buffer.getvalue()
        try:
            body = await asyncio.to_thread(archive)
        except (FileNotFoundError, web.HTTPNotFound):
            return web.json_response({"error": "History changed during download. Refresh History and try again."}, status=409)
        return web.Response(body=body, content_type="application/zip",
                            headers={"Content-Disposition": f'attachment; filename="fibo-batch-{run["id"][:10]}.zip"'})

    async def draft_upload(self, request):
        path = input_path(UPLOADS, request.match_info["name"])
        if not path.is_file():
            raise web.HTTPNotFound()
        return media_file_response(path, headers={"Cache-Control": "private, no-store"})

    async def submit_render(self, request, *, operation=None, handler=None):
        if operation is None:
            operation = request.match_info["mode"]
            handler = self.edit if operation == "edit" else self.generate
        async def preflight(data,operation):
            await render_pixel_preflight(data,operation)
            names=[n for n in request_media_names(data) if input_path(UPLOADS,n).is_file()]
            if names:await asyncio.to_thread(prepare_workspace_media,self.project_store,UPLOADS,names)
        return await self.render_queue.submit(request,operation=operation,handler=handler,preflight=preflight)

    async def queue_status(self, request):
        return await self.render_queue.queue_status(request)

    async def render_status(self, request):
        return await self.render_queue.render_status(request)

    async def cancel_render(self, request):
        return await self.render_queue.cancel_render(request)

    async def render_batch(self, data, seed, render, *, mode):
        data = without_removed_controls(data)
        prompt = ""  # Only internally generated captions may be reused within a batch.
        count = data.get("image_count", 1)
        if type(count) is not int or not 1 <= count <= 8:
            raise ValueError("Image count must be between 1 and 8.")
        preview_id = preview_id_from(data)
        job_id = data.get("job_id", preview_id)
        if job_id is not None:
            if not isinstance(job_id, str) or not re.fullmatch(r"[0-9a-f]{32}", job_id):
                raise ValueError("Invalid render job ID.")
            if self.render_queue.executing(job_id) or (HISTORY / (job_id + ".json")).exists():
                raise ValueError("Render job is already active.")
        else:
            job_id = uuid.uuid4().hex
        cancel = self.render_queue.cancel_token(job_id)
        images = []
        error = None
        history_error = False
        settings = {key: data[key] for key in ("instruction", "steps",
                    "image_count", "width", "height", "inspiration", "source", "ref2", "ref3", "ref4", "mask", "mask_feather", "vgl_writer", "outpaint", "outpaint_overlap") if key in data}
        append_to = data.get("append_to")
        history_id = job_id
        async with self.history_lock:
            run = {"id": job_id, "mode": mode, "settings": settings, "images": []}
            if append_to is not None:
                if not isinstance(append_to, str) or not re.fullmatch(r"[0-9a-f]{32}", append_to):
                    raise ValueError("Invalid batch ID.")
                saved = self.read_history(HISTORY / (append_to + ".json"))
                keys = ("instruction", "negative_prompt", "source", "ref2", "ref3", "ref4", "mask",
                        "inspiration", "width", "height", "outpaint", "outpaint_overlap", "mask_feather")
                if saved and saved["settings"].get("json_instruction"):
                    raise ValueError("A saved batch with a manual VGL override cannot be extended.")
                if (not saved or saved["mode"] != mode or
                        not any(not item.get("removed") for item in saved["images"]) or
                        saved["settings"].get("vgl_writer", "qwen") != settings.get("vgl_writer", "qwen") or
                        any((saved["settings"].get(key) or "") != (settings.get(key) or "") for key in keys)):
                    raise ValueError("This run does not match the saved batch.")
                history_id, run = append_to, saved
            self.render_queue.start_execution(job_id, history_id, cancel)
        try:
            async with self.edit_lock:
                for index in range(count):
                    if cancel.is_set():
                        break
                    image_seed = (seed - 1 + index) % MAX_SEED + 1
                    try:
                        result = await asyncio.to_thread(render, prompt, image_seed, preview_id, cancel)
                    except RenderCancelled:
                        break
                    except ComfyError as exc:
                        if not images:
                            raise
                        error = str(exc)
                        break
                    if not data.get("outpaint"):
                        prompt = result["prompt"]
                    image = await asyncio.to_thread(self.image_result, result, image_seed)
                    images.append(image)
                    result["path"] = await asyncio.to_thread(publish_output,result["path"],OUTPUTS,image["filename"],private=bool(data.get("layer_token")),run_id=history_id)
                    entry = {"filename": image["filename"], "seed": image_seed,
                             "vgl_writer": image["vgl_writer"], "vgl_model": image["vgl_model"],"transparent":image["transparent"],"width":image["width"],"height":image["height"]}
                    if append_to:
                        entry["settings"] = settings
                    run["images"].append(entry)
                    if not history_error:
                        try:
                            await asyncio.to_thread(self.save_history, run)
                            image["history_id"] = history_id
                            image["image_data"] = f"/local/history/{history_id}/image/{len(run['images']) - 1}"
                        except OSError as exc:
                            history_error = True
                            event("history_save_failed", logging.WARNING, error=exc)
                    if "image_data" not in image:
                        encoded = await asyncio.to_thread(lambda: base64.b64encode(result["path"].read_bytes()).decode("ascii"))
                        image["image_data"] = "data:image/png;base64," + encoded
                    recovery_image = dict(image)
                    if "history_id" in image:
                        recovery_image["image_data"] = (
                            f"/local/history/{history_id}/image/{len(run['images']) - 1}"
                        )
                    self.render_queue.checkpoint_image(job_id, recovery_image)
                    socket = self.preview_sockets.get(preview_id) if count > 1 else None
                    if socket is not None and not socket.closed:
                        try:
                            await socket.send_json({
                                "type": "batch_image", "data": {"index": index, "image": image},
                            })
                        except ConnectionError:
                            # The HTTP response still carries the full batch if the preview disconnects.
                            pass
        finally:
            self.render_queue.finish_execution(job_id, history_id)
        outcome = {
            "cancelled": cancel.is_set() and len(images) < count,
            **({"history_error": True} if history_error else {}),
            **({"batch_error": error} if error else {}),
        }
        self.render_queue.report_outcome(job_id, outcome)
        return web.json_response({**(images[0] if images else {}), "images": images, **outcome})

    async def preview(self, request):
        if request.headers.get("Origin") != f"http://{request.host.lower()}":
            raise web.HTTPForbidden()
        client_id = request.match_info["client_id"]
        if not re.fullmatch(r"[0-9a-f]{32}", client_id):
            raise web.HTTPBadRequest()
        await asyncio.shield(self.warmup_task)
        try:
            await asyncio.to_thread(self.backend.start)
        except ComfyError:
            raise web.HTTPServiceUnavailable()
        downstream = web.WebSocketResponse(heartbeat=30)
        async with ClientSession(timeout=ClientTimeout(total=5)) as session:
            try:
                upstream = await session.ws_connect(BASE + "/ws", params={"clientId": client_id}, heartbeat=30)
            except (ClientError, asyncio.TimeoutError):
                raise web.HTTPServiceUnavailable() from None
            async with upstream:
                if request.transport is None or request.transport.is_closing():
                    raise web.HTTPServiceUnavailable()
                # Register before the upgrade becomes visible to the browser.
                self.preview_sockets[client_id] = downstream
                try:
                    await downstream.prepare(request)
                except BaseException:
                    if self.preview_sockets.get(client_id) is downstream:
                        del self.preview_sockets[client_id]
                    raise

                async def forward_preview():
                    try:
                        async for message in upstream:
                            if message.type == WSMsgType.BINARY:
                                await downstream.send_bytes(message.data)
                            elif message.type == WSMsgType.TEXT:
                                event = json.loads(message.data)
                                if event.get("type") in {"executing", "progress"}:
                                    await downstream.send_json(event)
                    finally:
                        await downstream.close()

                forward = asyncio.create_task(forward_preview())
                try:
                    async for _ in downstream:
                        pass
                finally:
                    if self.preview_sockets.get(client_id) is downstream:
                        del self.preview_sockets[client_id]
                    forward.cancel()
                    await asyncio.gather(forward, return_exceptions=True)
        return downstream

    async def generate(self, data):
        try:
            data = without_removed_controls(data)
            width, height, steps = (data.get("width", 1024), data.get("height", 1024), data.get("steps", 4))
            GENERATE.validate(width,height,"Generate output")
            if type(steps) is not int or not 1 <= steps <= 8:
                raise ValueError("Generation steps must be between 1 and 8.")
            seed = seed_from(data)
            instruction = data.get("instruction", "")
            if not isinstance(instruction, str):
                raise ValueError("Prompt must be text.")
            instruction = instruction.strip()
            inspiration = None
            if data.get("inspiration"):
                inspiration = await asyncio.to_thread(self.open_image, data["inspiration"])
            if not (instruction or inspiration):
                raise ValueError("Describe an image.")
            writer = gemini_vgl.writer_from(data)
            data = {**data, "vgl_writer": writer}
            def render(caption, image_seed, preview_id, cancel):
                return gemini_vgl.render_with_writer(
                    lambda vgl: self.backend.generate(vgl, image_seed, steps, width, height, instruction, inspiration,
                                                      preview_id=preview_id, cancel=cancel),
                    writer, "generate", instruction, image_seed, generated_caption=caption, inspiration=inspiration, cancel=cancel, backend=self.backend)

            return await self.render_batch(data, seed, render, mode="generate")
        except (ValueError, TypeError, FileNotFoundError) as error:
            return web.json_response({"error": str(error)}, status=400)
        except ComfyError as error:
            return web.json_response({"error": str(error)}, status=502)
        except Exception as error:
            event("render_unhandled", logging.ERROR, error=error)
            return web.json_response({"error": "Local rendering failed. See the Studio log."}, status=500)

    async def edit(self, data):
        try:
            data = without_removed_controls(data)
            steps = steps_from(data)
            seed = seed_from(data)
            originals, mask = await asyncio.to_thread(self.inputs, data, rgba=True)
            source_revision=originals[0]
            images=await asyncio.to_thread(lambda:[mask_feather.model_rgb(image) for image in originals])
            feather_radius = mask_feather.radius_from(data)
            alpha = None
            inference_mask = mask
            if mask is not None:
                alpha = await asyncio.to_thread(mask_feather.feather, mask, feather_radius)
                inference_mask = await asyncio.to_thread(mask_feather.inference_mask, alpha, mask)
            elif feather_radius:
                raise ValueError("Select a mask before feathering.")
            expansion = data.get("outpaint")
            overlap = None
            if expansion is not None:
                if len(images) != 1 or data.get("mask"):
                    raise ValueError("Outpainting uses one source and its own mask. Remove references and brush masks.")
                outpainting.geometry(images[0].size, expansion)
                overlap = outpainting.normalize_overlap(data.get("outpaint_overlap"), images[0].size)
                detail = (data.get("instruction") or "").strip()
                instruction = outpainting.DEFAULT_INSTRUCTION + (" " + detail if detail else "")
            else:
                instruction = self.instruction(data)
            writer = gemini_vgl.writer_from(data)
            data = {**data, "vgl_writer": writer}
            loop = asyncio.get_running_loop()
            def render(caption, image_seed, preview_id, cancel):
                if expansion is not None:
                    def infer(patch, region_mask, index):
                        tile_seed = (image_seed - 1 + index) % MAX_SEED + 1
                        return gemini_vgl.render_with_writer(
                            lambda vgl: self.backend.render([patch], vgl, tile_seed, steps, region_mask, instruction,
                                preview_id=preview_id, cancel=cancel, edit_size=patch.size),
                            writer, "edit", instruction, tile_seed, images=[patch], mask=region_mask, cancel=cancel, backend=self.backend)
                    def progress(index, total, size, target):
                        event("outpaint_tile_started", tile=index, total=total)
                        async def notify():
                            socket = self.preview_sockets.get(preview_id)
                            if socket is not None and not socket.closed:
                                try:
                                    await socket.send_json({"type":"outpaint_region","data":{"index":index,"total":total}})
                                except ConnectionError:
                                    pass
                        loop.call_soon_threadsafe(lambda: asyncio.create_task(notify()))
                    return outpainting.render(source_revision, expansion, infer, self.backend.output, image_seed, cancel, progress, overlap=overlap)
                result = gemini_vgl.render_with_writer(
                    lambda vgl: self.backend.render(images, vgl, image_seed, steps, inference_mask, instruction,
                                                    preview_id=preview_id, cancel=cancel),
                    writer, "edit", instruction, image_seed, generated_caption=caption, images=images, mask=mask, cancel=cancel, backend=self.backend)
                started = time.perf_counter()
                mask_feather.finish_edit(result, source_revision, alpha)
                elapsed = time.perf_counter() - started
                result["seconds"] = round(result["seconds"] + elapsed, 3)
                result["total_seconds"] = round(result["total_seconds"] + elapsed, 3)
                return result

            return await self.render_batch(data, seed, render, mode="edit")
        except (ValueError, TypeError, FileNotFoundError) as error:
            return web.json_response({"error": str(error)}, status=400)
        except ComfyError as error:
            return web.json_response({"error": str(error)}, status=502)
        except Exception as error:
            event("render_unhandled", logging.ERROR, error=error)
            return web.json_response({"error": "Local rendering failed. See the Studio log."}, status=500)

if __name__ == "__main__":
    if not configure_logging():
        print("Studio diagnostics could not open the log file.", flush=True)
    event("studio_starting", port=STUDIO_PORT)
    try:
        for path in (UPLOADS, OUTPUTS):
            path.mkdir(parents=True, exist_ok=True)
        network = LocalNetwork(STUDIO_PORT)
        studio = Studio(network=network)

        def open_local_editor():
            try:
                os.startfile(f"http://127.0.0.1:{STUDIO_PORT}/")
            except OSError as error:
                event("studio_browser_open_failed", logging.ERROR, error=error)

        auto_open = (sys.platform == "win32" and sys.argv[1:] == ["--open-managed"]
                     and (RUNTIME / "managed-install").is_file())
        asyncio.run(serve(studio.app, network, control=StopControl(RUNTIME / "control"),
                          begin_stop=studio.begin_stop, on_ready=open_local_editor if auto_open else None))
    except KeyboardInterrupt:
        pass
    except Exception as error:
        event("studio_service_failed", logging.ERROR, error=error)
        print("Studio could not start or stopped unexpectedly. See the Studio log.", flush=True)
        raise SystemExit(1) from None
    finally:
        event("studio_stopped")
