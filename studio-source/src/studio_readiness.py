"""Cheap editor and per-tool admission checks, independent of model residency."""
import asyncio
from contextlib import closing
import re
import sqlite3
import tempfile
import time

from aiohttp import ClientError, ClientSession, ClientTimeout

import gemini_vgl
import kandinsky_backend
import native_prompt_guard as native_guard
from paths import COMFY
from comfy_backend import BASE, SETUP_WORKER, TEXT_ENCODER, WORKSPACE
from paths import missing_managed_qwen_support

FIBO_NODES = {"UNETLoader", "CLIPLoader", "VAELoader", "TextEncodeFibo2", "KSampler", "VAEDecode", "SaveImage"}
BACKGROUND_NODES = {"LoadBackgroundRemovalModel", "RemoveBackground", "JoinImageWithAlpha"}
UPSCALE_NODES = {"LoadKandinskyImageSR", "KandinskyImageSRUpscale"}
QWEN_NODES = {"FiboGenerateVGL", "FiboWriteVGL", "FiboVGLResult"}
GEMINI_NODES = {"FiboGeminiVGL", "FiboVGLResult"}
ALL_NODES = FIBO_NODES | BACKGROUND_NODES | UPSCALE_NODES | QWEN_NODES | GEMINI_NODES
ENTRY = re.compile(r'<script\s+type="module"\s+src="/(studio-app\.[a-f0-9]{16,64}\.mjs)(?:\?[^"]+)?"')


def check_editor(web_root, store):
    try:
        entry = ENTRY.search((web_root / "studio.html").read_text(encoding="utf-8"))
        if not entry or not (web_root / entry[1]).is_file():
            return "Studio web files are missing or incomplete."
        # BEGIN IMMEDIATE probes real write access without modifying a project.
        with closing(sqlite3.connect(store.db.as_uri() + "?mode=rw", uri=True, timeout=.25)) as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("SELECT id FROM projects LIMIT 1")
            db.rollback()
        with tempfile.TemporaryFile(dir=store.root) as probe:
            probe.write(b"studio readiness")
    except (OSError, ValueError, sqlite3.Error):
        return "Studio could not read its web files or write to project storage."
    return None


async def nodes_ready():
    async with ClientSession(timeout=ClientTimeout(total=1.5), trust_env=False) as session:
        async def probe(name):
            try:
                async with session.get(f"{BASE}/object_info/{name}") as response:
                    return name if response.ok and name in await response.json() else None
            except (ClientError, TimeoutError, ValueError):
                return None
        async def accepts_queue():
            try:
                async with session.get(f"{BASE}/queue") as response:
                    value = await response.json() if response.ok else None
                    return isinstance(value, dict) and isinstance(value.get("queue_pending"), list)
            except (ClientError, TimeoutError, ValueError):
                return False
        queue, *nodes = await asyncio.gather(accepts_queue(), *(probe(name) for name in sorted(ALL_NODES)))
        return frozenset(filter(None, nodes)) if queue else frozenset()


class StudioReadiness:
    def __init__(self):
        self._cache = None
        self._lock = asyncio.Lock()

    async def registered_nodes(self, process):
        if process is None or process.poll() is not None:
            self._cache = None
            return frozenset()
        async with self._lock:
            if self._cache and self._cache[0] is process and self._cache[1] > time.monotonic():
                return self._cache[2]
            nodes = await nodes_ready()
            self._cache = process, time.monotonic() + 4, nodes
            return nodes

    async def check(self, studio, web_root, turbo, background):
        editor_error, nodes = await asyncio.gather(
            asyncio.to_thread(check_editor, web_root, studio.project_store),
            self.registered_nodes(studio.backend.process if not SETUP_WORKER or studio.backend.listener_owned() else None),
        )
        files = WORKSPACE / "models"
        fibo_missing = next((name for path, name in (
            (turbo, "FIBO checkpoint"),
            (files / "text_encoders" / TEXT_ENCODER, "text encoder"),
            (files / "vae" / "flux2-vae.safetensors", "VAE"),
        ) if not path.is_file()), None)
        recovery=native_guard.pending(BASE,COMFY) is not None
        def reason(required, missing=None):
            if studio.stopping:
                return "Studio is shutting down."
            if recovery:return native_guard.RECOVERY_MESSAGE
            if missing:
                return f"Missing or incomplete: {missing}."
            if not nodes:
                return getattr(studio.backend, "failure_reason", None) or "The private AI worker is not ready."
            if not required <= nodes:
                return "The AI worker is missing a required workflow component."
            return None
        try:
            upscale_model = kandinsky_backend.ready()
        except OSError:
            upscale_model = False
        generation = reason(FIBO_NODES, fibo_missing)
        upscale = reason(UPSCALE_NODES)
        if upscale is None and not upscale_model:
            upscale = kandinsky_backend.readiness_reason() or "Kandinsky upscale model is not ready."
        background_error = reason(BACKGROUND_NODES, None if background.is_file() else "background removal model")
        qwen_missing = None if (files / "text_encoders" / TEXT_ENCODER).is_file() else "Qwen encoder"
        support_missing = missing_managed_qwen_support()
        if qwen_missing is None and support_missing:
            qwen_missing = f"Qwen support file {support_missing}"
        qwen = reason(QWEN_NODES, qwen_missing)
        gemini = reason(GEMINI_NODES, None if gemini_vgl.available() else "Gemini configuration")
        sam = "Studio is shutting down." if studio.stopping else native_guard.RECOVERY_MESSAGE if recovery else studio.segmenter.unavailable_reason
        errors = dict(editor=editor_error, generate=generation, edit=generation, background=background_error,
                      upscale=upscale, segmentation=sam, qwen=qwen, gemini=gemini)
        return {"loaded": bool(nodes), "editor_ready": editor_error is None,
                "generation_ready": generation is None, "edit_ready": generation is None,
                "background_removal_ready": background_error is None,
                "upscale_ready": upscale is None, "segmentation_ready": sam is None,
                "vgl_writers": {"off": True, "qwen": qwen is None, "gemini": gemini is None},
                "readiness_reasons": {key: error for key, error in errors.items() if error}}
