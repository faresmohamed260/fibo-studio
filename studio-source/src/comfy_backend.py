"""Run native ComfyUI FIBO edits in an isolated server using the installed models."""
import json
import logging
from hmac import compare_digest
import os
import subprocess
import time
import uuid
from threading import Event, RLock
from pathlib import Path

import requests
from PIL import Image, ImageFilter

from paths import AI_PYTHON, COMFY_MAIN, MANAGED_INSTALL, SRC, COMFY as RUNTIME, WORKSPACE, OUTPUTS
from staged_inputs import StagedInputs, reap_staged_inputs
import native_prompt_guard as native_guard
from comfy_model_recovery import ComfyError, ModelReadError, reader_failure, one_reader_retry
from studio_logging import event
from gemini_transport import gemini_failure_code, GEMINI_FAILURE_MESSAGES
MAIN = COMFY_MAIN
PORT = 8192
IDLE_CLEANUP_SECONDS = 300
MAX_RECOVERY_ATTEMPTS = 3
RECOVERY_BACKOFF_SECONDS = (30, 60, 120)
VGL_MODEL = "Gemini (Bria SDK)"
TEXT_ENCODER = "qwen3vl_4b_int8_convrot.safetensors"
TURBO_MODEL = "fibo2_edit_turbo_int8_convrot.safetensors"
TURBO_WEIGHTS = WORKSPACE / "models" / "diffusion_models" / TURBO_MODEL
BASE = f"http://127.0.0.1:{PORT}"
PYTHON = AI_PYTHON
SETUP_WORKER = False


def configure_disposable_worker(port):
    global PORT, BASE, SETUP_WORKER
    if not MANAGED_INSTALL or not RUNTIME.parent.name.startswith('.fibo-setup-probe-'):
        raise ValueError('AI verification requires a disposable managed Studio.')
    if type(port) is not int or not 1024 <= port <= 65535 or port == PORT:
        raise ValueError('Choose a private AI verification port.')
    PORT, BASE, SETUP_WORKER = port, f'http://127.0.0.1:{port}', True

def configure_pinokio_worker(port):
    """Select a loopback port for the managed, app-owned worker."""
    global PORT, BASE, SETUP_WORKER
    if not MANAGED_INSTALL or RUNTIME.name != "comfy" or RUNTIME.parent.name != "runtime":
        raise ValueError("Pinokio requires an app-owned managed runtime.")
    if type(port) is not int or not 1024 <= port <= 65535 or port == PORT:
        raise ValueError("Choose an unused private AI worker port.")
    # Enable the existing challenge/PID listener-ownership validation.
    PORT, BASE, SETUP_WORKER = port, f"http://127.0.0.1:{port}", True


class RenderCancelled(ComfyError):
    pass

def public_execution_failure(details):
    """Translate native diagnostic text to safe, actionable categories."""
    code = gemini_failure_code(details)
    if code: return GEMINI_FAILURE_MESSAGES[code]
    value = str(details).lower()
    if "out of memory" in value or "not enough memory" in value:
        return "AI worker ran out of memory. Try a smaller image or close other GPU apps."
    if "missing" in value or "not installed" in value or "no module named" in value:
        return "AI worker dependency missing or incomplete. Repair the installation and try again."
    if "timeout" in value or "timed out" in value:
        return "AI worker timed out. Check Studio logs before retrying."
    return "AI worker failed to complete the job. Check Studio logs and try again."


def node(kind, **inputs):
    return {"class_type": kind, "inputs": inputs}

def build_graph(files, prompt, seed, steps, prefix, *, size=None):
    width, height = size or (0, 0)
    images = {f"images.image_{i}": [f"image-{i}", 0] for i in range(1, len(files) + 1)}
    graph = {
        "1": node("UNETLoader", unet_name=TURBO_MODEL, weight_dtype="default"),
        "2": node("CLIPLoader", clip_name=TEXT_ENCODER, type="fibo2", device="default"),
        "3": node("VAELoader", vae_name="flux2-vae.safetensors"),
        "5": node("TextEncodeFibo2", clip=["2", 0], vae=["3", 0], prompt=prompt,
                  negative_prompt="", width=width, height=height, batch_size=1, **images),
        "6": node("KSampler", model=["1", 0], seed=seed, steps=steps, cfg=1.0, sampler_name="euler",
                  scheduler="simple", positive=["5", 0], negative=["5", 1], latent_image=["5", 2], denoise=1.0),
        "7": node("VAEDecode", samples=["6", 0], vae=["3", 0]),
        "8": node("SaveImage", images=["7", 0], filename_prefix=prefix),
    }
    for i, name in enumerate(files, 1):
        graph[f"image-{i}"] = node("LoadImage", image=name)
    return graph

BG_WEIGHTS = WORKSPACE / "models" / "background_removal" / "birefnet.safetensors"
def build_background_graph(filename, prefix):
    return {
        "1": node("LoadImage", image=filename),
        "2": node("LoadBackgroundRemovalModel", bg_removal_name=BG_WEIGHTS.name),
        "3": node("RemoveBackground", bg_removal_model=["2",0], image=["1",0]),
        "4": node("InvertMask", mask=["3",0]),
        "5": node("JoinImageWithAlpha", image=["1",0], alpha=["4",0]),
        "6": node("SaveImage", images=["5",0], filename_prefix=prefix),
    }

def validate_background_settings(settings):
    if not isinstance(settings, dict):
        raise ValueError("Invalid background settings.")
    result = {}
    for name, lo, hi in (("threshold", 0, 100), ("edge_softness", 0, 20), ("edge_expand", -20, 20)):
        value = settings.get(name, 0)
        if type(value) is not int or not lo <= value <= hi:
            raise ValueError(f"{name} must be an integer from {lo} to {hi}.")
        result[name] = value
    fill = settings.get("fill_holes", False)
    maximum = settings.get("max_hole_size", 5)
    if type(fill) is not bool or type(maximum) is not int or not 1 <= maximum <= 25:
        raise ValueError("Invalid hole filling settings.")
    result.update(fill_holes=fill, max_hole_size=maximum)
    return result

def fill_background_holes(alpha, maximum):
    import numpy as np
    from scipy import ndimage
    pixels = np.array(alpha)
    regions, count = ndimage.label(pixels < 128, structure=np.ones((3, 3), dtype=bool))
    if not count:
        return alpha
    sizes = np.bincount(regions.ravel())
    eligible = sizes <= max(1, pixels.size * maximum / 100)
    eligible[0] = False
    border = np.unique(np.concatenate((regions[0], regions[-1], regions[:,0], regions[:,-1])))
    eligible[border] = False
    pixels[eligible[regions]] = 255
    return Image.fromarray(pixels)

def refine_background_alpha(alpha, settings):
    threshold = settings["threshold"]
    expand = settings["edge_expand"]
    softness = settings["edge_softness"]
    if threshold:
        cutoff = threshold * 255 / 100
        alpha = alpha.point([255 if value >= cutoff else 0 for value in range(256)])
    if settings.get("fill_holes"):
        alpha = fill_background_holes(alpha, settings["max_hole_size"])
    if expand:
        filter_type = ImageFilter.MaxFilter if expand > 0 else ImageFilter.MinFilter
        alpha = alpha.filter(filter_type(2 * abs(expand) + 1))
    if softness:
        alpha = alpha.filter(ImageFilter.GaussianBlur(softness))
    return alpha

class ComfyBackend:
    def __init__(self):
        self.process = None
        self.lifecycle_lock = RLock()
        self.stopping = Event()
        self.last_activity = time.monotonic()
        self.idle_released = False
        self.next_restart = 0.0
        self.recovery_attempts = 0
        self.failure_reason = None
        self.next_input_sweep = 0.0
        self.input = RUNTIME / "input"
        self.output = OUTPUTS
        self._worker_challenge = None

    def listener_owned(self):
        if not SETUP_WORKER:
            return True
        if self.process is None or self.process.poll() is not None or not self._worker_challenge:
            return False
        from studio_worker_identity import owns_loopback_listener
        try:
            value = json.loads((RUNTIME / "worker-identity.json").read_text(encoding="ascii"))
            return (compare_digest(value["challenge"], self._worker_challenge)
                    and owns_loopback_listener(PORT, value["pid"]))
        except (OSError, KeyError, TypeError, ValueError, RuntimeError):
            return False

    def start(self):
        with self.lifecycle_lock:
            self.last_activity = time.monotonic()
            self.idle_released = False
            try:
                if self.stopping.is_set():raise RenderCancelled("Studio is shutting down.")
                self._recover_unresolved_prompt()
                self._start()
            except RenderCancelled:
                raise
            except ComfyError as error:
                self.failure_reason = str(error)
                raise
            except OSError as error:
                # Details stay in the native/local log; do not expose local paths.
                from studio_logging import event
                import logging
                event("worker_start_os_error", logging.WARNING, error=error)
                reason = ("AI worker permission denied. Check the installation and restart Studio."
                          if isinstance(error, PermissionError) else
                          "AI worker could not launch. Check the installation and restart Studio.")
                self.failure_reason = reason
                raise ComfyError(reason) from error
            except (ValueError, TypeError, AttributeError) as error:
                self.failure_reason = "AI worker returned invalid startup information. Restart Studio."
                raise ComfyError(self.failure_reason) from error
            self.failure_reason = None
            self.recovery_attempts = 0
            return None

    def _recover_unresolved_prompt(self):
        unresolved=native_guard.pending(BASE,RUNTIME)
        if unresolved is None:return
        # Only the process tracked by this Studio is eligible for retirement.
        # Never infer idle or kill an unrelated process from a missing response.
        if self.process is None:
            raise ComfyError(native_guard.RECOVERY_MESSAGE)
        if self.process.poll() is None:
            if not SETUP_WORKER or not self.listener_owned():
                raise ComfyError(native_guard.RECOVERY_MESSAGE)
            try:
                response=requests.get(BASE+"/queue",timeout=2)
                response.raise_for_status()
                running,pending=native_guard.queue_ids(response.json())
            except (requests.RequestException,ValueError,TypeError) as exc:
                raise ComfyError(native_guard.RECOVERY_MESSAGE) from exc
            if (running|pending)-{unresolved[0]}:
                raise ComfyError(native_guard.RECOVERY_MESSAGE)
        # Native stop has a bounded graceful/forced fallback for this owned
        # child, and removes quarantined files only after confirmed exit.
        self._stop()
        native_guard.require_clear(BASE,RUNTIME)

    def worker_responding(self):
        if not self.listener_owned():
            return False
        try:
            response = requests.get(BASE + "/system_stats", timeout=2)
            data = response.json() if response.ok else None
            return isinstance(data, dict) and isinstance(data.get("system"), dict) and bool(data["system"].get("comfyui_version"))
        except (requests.RequestException, ValueError, TypeError):
            return False

    def _start(self):
        if self.stopping.is_set():
            raise RenderCancelled("Studio is shutting down.")
        if not MAIN.is_file() or not PYTHON.is_file():
            raise ComfyError("The private AI runtime is not installed.")
        if self.process is not None and self.process.poll() is None:
            if self.worker_responding():
                return
            # A running but unreachable or unverified process may own an uncertain job.
            # Do not kill or replay work merely because HTTP or ownership probing failed.
            raise ComfyError("AI worker is not responding. Wait for recovery or restart Studio.")
        if not SETUP_WORKER:
            try:
                requests.get(BASE + "/system_stats", timeout=1).raise_for_status()
            except requests.RequestException:
                pass
            else:
                raise ComfyError(f"Port {PORT} is already occupied.")
        for directory in (self.input, self.output):
            directory.mkdir(parents=True, exist_ok=True)
        config = RUNTIME / "models.yaml"
        config.write_text(
            f"fibo:\n    base_path: {json.dumps((WORKSPACE / 'models').as_posix(), ensure_ascii=False)}\n"
            "    diffusion_models: diffusion_models\n    text_encoders: text_encoders\n    vae: vae\n    background_removal: background_removal\n",
            encoding="utf-8",
        )
        flags = ["--listen", "127.0.0.1", "--port", str(PORT), "--base-directory", str(RUNTIME),
                 "--output-directory", str(self.output), "--extra-model-paths-config", str(config),
                 "--disable-all-custom-nodes", "--whitelist-custom-nodes", "fibo_vgl", "kandinsky-imagesr",
                 "--cache-ram", "16", "24", "--preview-method", "latent2rgb", "--disable-auto-launch"]
        env = os.environ.copy()
        env.pop("FIBO_SETUP_WORKER_RECORD", None)
        env.pop("FIBO_SETUP_WORKER_CHALLENGE", None)
        if SETUP_WORKER:
            self._worker_challenge = uuid.uuid4().hex
            env["FIBO_SETUP_WORKER_RECORD"] = str(RUNTIME / "worker-identity.json")
            env["FIBO_SETUP_WORKER_CHALLENGE"] = self._worker_challenge
        if MANAGED_INSTALL:
            for key in tuple(env):
                if key.upper() in ("PYTHONPATH", "PYTHONHOME", "PYTHONUSERBASE"):
                    env.pop(key, None)
            env["PYTHONNOUSERSITE"] = "1"
        else:
            env["PYTHONPATH"] = str(RUNTIME / "python-dependencies")
        env["HF_HUB_OFFLINE"] = "1"
        env["TRANSFORMERS_OFFLINE"] = "1"
        # XGrammar uses the verified native wheel, not a JIT-compiled optional extension.
        env["TVM_FFI_DISABLE_TORCH_C_DLPACK"] = "1"
        log_path = RUNTIME / "server.log"
        if log_path.is_file():
            log_path.replace(RUNTIME / "server.previous.log")
        with log_path.open("w", encoding="utf-8") as log:
            self.process = subprocess.Popen(
                [str(PYTHON), "-u", str(SRC / "comfy_child.py"), str(MAIN), *flags], cwd=RUNTIME, env=env,
                stdin=subprocess.PIPE,
                stdout=log, stderr=subprocess.STDOUT, creationflags=subprocess.CREATE_NO_WINDOW,
            )
        deadline = time.monotonic() + 120
        while not self.stopping.is_set() and time.monotonic() < deadline:
            if self.process.poll() is not None:
                break
            if self.worker_responding():
                return
            time.sleep(0.4)
        exited = self.process.poll() is not None
        self.stop()
        if self.stopping.is_set():
            raise RenderCancelled("Studio is shutting down.")
        if exited:
            raise ComfyError("AI worker stopped during startup. Check Studio logs and restart Studio.")
        raise ComfyError("AI worker startup timed out. Check Studio logs and restart Studio.")

    def stop(self):
        with self.lifecycle_lock:
            return self._stop()

    def _stop(self):
        owned=self.process
        if self.process is not None and self.process.poll() is None:
            child = self.process
            if child.stdin:
                try:
                    child.stdin.close()
                except OSError:
                    pass
            try:
                child.wait(timeout=2)
            except subprocess.TimeoutExpired:
                subprocess.run(["taskkill", "/PID", str(child.pid), "/T", "/F"],
                               capture_output=True, timeout=2, check=False)
                child.wait(timeout=1)
        self.process = None
        self.idle_released = True
        if owned is not None and owned.poll() is not None:
            native_guard.retire(BASE,RUNTIME)

    def maintain_worker(self):
        """Recover the private process, not Studio, if it exits unexpectedly."""
        with self.lifecycle_lock:
            if self.stopping.is_set():
                return False
            if native_guard.pending(BASE,RUNTIME) is not None:
                if time.monotonic()<self.next_restart:return False
                if self.recovery_attempts>=MAX_RECOVERY_ATTEMPTS:
                    self.failure_reason=native_guard.RECOVERY_MESSAGE
                    return False
                self.recovery_attempts+=1
                delay=RECOVERY_BACKOFF_SECONDS[self.recovery_attempts-1]
                try:
                    self.start()
                    return True
                finally:
                    self.next_restart=time.monotonic()+delay
            if self.process is not None and self.process.poll() is None:
                # Called only while Studio is idle. A failed probe is not proof
                # the native queue is empty, so don't kill an unresponsive worker.
                if self.worker_responding():
                    self.failure_reason = None
                    self.recovery_attempts = 0
                else:
                    self.failure_reason = "AI worker is not responding. Wait for recovery or restart Studio."
                return False
            if time.monotonic() < self.next_restart:
                return False
            if self.recovery_attempts >= MAX_RECOVERY_ATTEMPTS:
                self.failure_reason = "AI worker recovery stopped after repeated failures. Check the installation and restart Studio."
                return False
            self.recovery_attempts += 1
            delay = RECOVERY_BACKOFF_SECONDS[self.recovery_attempts - 1]
            try:
                self.start()
            except (ComfyError, OSError) as error:
                if self.recovery_attempts >= MAX_RECOVERY_ATTEMPTS:
                    self.failure_reason = "AI worker recovery stopped after repeated failures. Check the installation and restart Studio."
                elif not self.failure_reason:
                    self.failure_reason = "AI worker could not restart. Recovery will retry."
                raise
            finally:
                self.next_restart = time.monotonic() + delay
            return True

    def release_if_idle(self, seconds=IDLE_CLEANUP_SECONDS):
        """Ask ComfyUI to unload weights once per idle window."""
        with self.lifecycle_lock:
            if native_guard.pending(BASE,RUNTIME) is not None:return False
            if self.process is None or self.process.poll() is not None:
                return False
            if self.idle_released or time.monotonic() - self.last_activity < seconds:
                return False
            try:
                response = requests.get(BASE + "/queue", timeout=3)
                response.raise_for_status()
                queue = response.json()
                if not isinstance(queue, dict) or any(
                    not isinstance(queue.get(key), list) for key in ("queue_running", "queue_pending")
                ):
                    return False
                if queue["queue_running"] or queue["queue_pending"]:
                    self.last_activity = time.monotonic()
                    return False
                response = requests.post(BASE + "/free", json={"unload_models": True}, timeout=3)
                response.raise_for_status()
            except (requests.RequestException, ValueError):
                return False
            # An HTTP 200 queues the native release. It does not report bytes freed.
            self.idle_released = True
            return True

    def yield_gpu_for_selection(self):
        """Allow the separate SAM process to start without stopping ComfyUI."""
        with self.lifecycle_lock:
            native_guard.require_clear(BASE,RUNTIME)
            if self.process is None or self.process.poll() is not None:
                return
            floor = 3 * 1024**3
            def has_room():
                response = requests.get(BASE + "/system_stats", timeout=2)
                response.raise_for_status()
                devices = response.json().get("devices") or []
                return any(device.get("vram_free", 0) >= floor for device in devices)
            try:
                if has_room():
                    return
                self.release_if_idle(0)
                deadline = time.monotonic() + 8
                while time.monotonic() < deadline:
                    if self.process.poll() is not None or has_room():
                        return
                    time.sleep(0.3)
            except (requests.RequestException, ValueError):
                pass
            raise ComfyError("Smart Selection is waiting for GPU memory. Try again in a moment.")

    def reconcile_staged_inputs(self):
        with self.lifecycle_lock:
            if native_guard.pending(BASE,RUNTIME) is not None:return 0
            if self.process is None or self.process.poll() is not None:
                return 0
            now = time.monotonic()
            if now < self.next_input_sweep:
                return 0
            self.next_input_sweep = now + 30
            def read_queue():
                response = requests.get(BASE + "/queue", timeout=3)
                response.raise_for_status()
                return response.json()
            try:
                return reap_staged_inputs(self.input, read_queue)
            except (requests.RequestException, ValueError):
                return 0

    def remove_background(self, image, settings=None, cancel=None):
        if cancel is not None and cancel.is_set(): raise RenderCancelled()
        settings = validate_background_settings(settings or {})
        if not BG_WEIGHTS.is_file():
            raise ComfyError("BiRefNet weights missing.")
        self.start()
        if cancel is not None and cancel.is_set(): raise RenderCancelled()
        job = uuid.uuid4().hex
        prefix = "background-" + job
        staged = StagedInputs(self.input, job)
        completed = False
        try:
            filename = staged.save(image)
            started = time.perf_counter()
            payload = {"prompt": build_background_graph(filename, prefix)}
            staged.submitting = True
            response = requests.post(BASE + "/prompt", json=payload, timeout=15)
            if not response.ok:
                if response.status_code == 400:
                    staged.submitting = False
                raise ComfyError("AI worker rejected the workflow. Check Studio logs and try again.")
            prompt_id = response.json()["prompt_id"]
            interrupt_sent = False
            while time.perf_counter() - started < 300:
                response = requests.get(f"{BASE}/history/{prompt_id}", timeout=10)
                response.raise_for_status()
                history = response.json().get(prompt_id)
                if history is not None:
                    completed = True
                    break
                if cancel is not None and cancel.is_set() and not interrupt_sent:
                    requests.post(BASE + "/queue", json={"delete": [prompt_id]}, timeout=10).raise_for_status()
                    queued = requests.get(BASE + "/queue", timeout=10)
                    queued.raise_for_status()
                    if any(entry[1] == prompt_id for entry in queued.json()["queue_running"]):
                        requests.post(BASE + "/interrupt", json={"prompt_id": prompt_id}, timeout=10).raise_for_status()
                    else:
                        completed = True
                        final = requests.get(f"{BASE}/history/{prompt_id}", timeout=10)
                        final.raise_for_status()
                        history = final.json().get(prompt_id)
                        if history is None: raise RenderCancelled()
                        break
                    interrupt_sent = True
                time.sleep(.25)
            else:
                raise ComfyError("Background removal timed out.")
            if history["status"]["status_str"] != "success":
                if cancel is not None and cancel.is_set(): raise RenderCancelled()
                errors = [item.get("exception_message","") for kind,item in history["status"]["messages"] if kind == "execution_error"]
                raise ComfyError(public_execution_failure(errors))
            filename = history["outputs"]["6"]["images"][0]["filename"]
            if Path(filename).name != filename or not filename.startswith(prefix + "_"):
                raise ComfyError("Unexpected output filename.")
            output = self.output / filename
            with Image.open(output) as result:
                if result.mode != "RGBA" or result.size != image.size:
                    raise ComfyError("Expected original-size RGBA PNG.")
                if any(settings[key] for key in ("threshold", "edge_softness", "edge_expand", "fill_holes")):
                    refined = image.convert("RGBA")
                    refined.putalpha(refine_background_alpha(result.getchannel("A"), settings))
                else:
                    refined = None
            if refined is not None:
                temporary = output.with_suffix(".tmp")
                try:
                    refined.save(temporary, "PNG")
                    temporary.replace(output)
                finally:
                    temporary.unlink(missing_ok=True)
            return {"path":output,"seconds":round(time.perf_counter()-started,3)}
        except requests.RequestException as error:
            raise ComfyError("ComfyUI backend did not respond.") from error
        except (KeyError, IndexError, TypeError, ValueError, OSError) as error:
            raise ComfyError("AI worker did not produce a valid result. Check Studio logs and try again.") from error
        finally:
            staged.finish(completed)

    def render(self, images, prompt, seed, steps, mask, instruction="", preview_id=None, *,
               cancel=None, edit_size=None):
        return self.run(images, prompt, seed, steps, mask, instruction, render=True, preview_id=preview_id,
                        cancel=cancel, edit_size=edit_size)

    def generate(self, prompt, seed, steps, width, height, instruction, inspiration=None, preview_id=None, *,
                 cancel=None):
        if not TURBO_WEIGHTS.is_file():
            raise ComfyError("FIBO 2.0 Edit Turbo weights are missing.")
        # Direct-prompt inspiration retains the reference as native image conditioning.
        direct = prompt == instruction or (not instruction and prompt == "Create a new composition inspired by the reference image.")
        refs = [inspiration] if direct and inspiration is not None else []
        return self.run(refs, prompt, seed, steps, None, instruction, render=True,
                        size=(width, height), inspiration=inspiration, preview_id=preview_id,
                        cancel=cancel)

    def write_vgl(self, images, seed, mask, instruction, *, mode="edit", inspiration=None, cancel=None, provider="qwen"):
        result = self.run(images, "", seed, 4, mask, instruction, render=False,
                          writer_mode=mode, inspiration=inspiration, cancel=cancel, writer_provider=provider)
        return {"json_instruction": result["prompt"], "seed": seed, "seconds": result["vgl_seconds"],
                "model": "Gemini 3.5 Flash-Lite" if provider == "gemini-cloud" else "Qwen3-VL-4B INT8 ConvRot (local)"}

    def _recover_model_reader(self, cancel):
        # This is a terminal worker failure, not an uncertain submission. Stop
        # only this backend's owned process after confirming its queue is empty.
        with self.lifecycle_lock:
            if self.stopping.is_set() or (cancel is not None and cancel.is_set()):
                raise RenderCancelled()
            if self.process is None or self.process.poll() is not None or not self.listener_owned():
                return False
            try:
                response = requests.get(BASE + "/queue", timeout=3)
                response.raise_for_status()
                queue = response.json()
                if (not isinstance(queue, dict) or queue.get("queue_pending") != []
                        or queue.get("queue_running") != []):
                    return False
            except (requests.RequestException, ValueError):
                return False
            if self.stopping.is_set() or (cancel is not None and cancel.is_set()):
                raise RenderCancelled()
            event("model_reader_worker_recovery", logging.WARNING, attempt=1)
            self._stop()
            return True

    def run(self, images, prompt, seed, steps, mask, instruction, *, render, size=None, inspiration=None,
            preview_id=None, cancel=None, edit_size=None, writer_mode="edit", writer_provider="qwen"):
        started = time.perf_counter()
        recovered = False
        def attempt():
            return self._run_once(images, prompt, seed, steps, mask, instruction, render=render,
                                  size=size, inspiration=inspiration, preview_id=preview_id,
                                  cancel=cancel, edit_size=edit_size, writer_mode=writer_mode,
                                  writer_provider=writer_provider)
        def recover():
            nonlocal recovered
            recovered = self._recover_model_reader(cancel)
            return recovered
        result = one_reader_retry(attempt, recover, allowed=render or writer_provider == "qwen")
        if recovered:
            wall = round(time.perf_counter() - started, 3)
            extra = max(0, wall - result["total_seconds"])
            key = "seconds" if render else "vgl_seconds"
            result[key] = round(result[key] + extra, 3)
            result["total_seconds"] = wall
            event("model_reader_worker_recovered")
        return result

    def _run_once(self, images, prompt, seed, steps, mask, instruction, *, render, size=None, inspiration=None,
                  preview_id=None, cancel=None, edit_size=None, writer_mode="edit", writer_provider="qwen"):
        if cancel is not None and cancel.is_set():
            raise RenderCancelled()
        self.start()
        job = uuid.uuid4().hex
        prefix = f'{"generate" if size else "edit"}-{seed}-{job[:10]}'
        staged = StagedInputs(self.input, job)
        save_image = staged.save

        completed = False
        try:
            inputs = [save_image(image) for image in images]
            graph = {}
            if render:
                render_inputs = inputs.copy()
                if mask is not None:
                    gray = Image.new("RGB", images[0].size, (128,) * 3)
                    render_inputs[0] = save_image(Image.composite(gray, images[0], mask))
                graph = build_graph(render_inputs, prompt, seed, steps, prefix, size=size or edit_size)
            else:
                args = {"instruction": instruction, "seed": seed % (2**31)}
                if writer_provider == "gemini-cloud":
                    args["mode"] = writer_mode
                else:
                    graph["2"] = node("CLIPLoader", clip_name=TEXT_ENCODER, type="fibo2", device="default")
                    args["clip"] = ["2", 0]
                if writer_mode == "generate":
                    kind = "FiboGenerateVGL"
                    if inspiration is not None:
                        graph["inspiration"] = node("LoadImage", image=save_image(inspiration))
                        args["inspiration"] = ["inspiration", 0]
                elif writer_mode == "edit" and inputs:
                    kind = "FiboWriteVGL"
                    for i, filename in enumerate(inputs, 1):
                        key = f"image_{i}"
                        graph[key] = node("LoadImage", image=filename)
                        args[key] = [key, 0]
                    if mask is not None:
                        graph["mask"] = node("LoadImage", image=save_image(mask.convert("RGB")))
                        args["mask_image"] = ["mask", 0]
                else:
                    raise ComfyError("An edit caption requires a source image.")
                graph["writer"] = node("FiboGeminiVGL" if writer_provider == "gemini-cloud" else kind, **args)
                graph["caption"] = node("FiboVGLResult", vgl=["writer", 0], seconds=["writer", 1])
            if render and (not isinstance(prompt, str) or not prompt.strip()):
                raise ComfyError("A prompt or VGL caption is required.")
            started = time.perf_counter()
            submission = {"prompt": graph}
            if preview_id:
                submission["client_id"] = preview_id
            if cancel is not None and cancel.is_set():
                raise RenderCancelled()
            staged.submitting = True
            response = requests.post(BASE + "/prompt", json=submission, timeout=15)
            if not response.ok:
                if response.status_code == 400:
                    staged.submitting = False
                raise ComfyError("AI worker rejected the workflow. Check Studio logs and try again.")
            prompt_id = response.json()["prompt_id"]
            interrupt_sent = False
            while time.perf_counter() - started < 900:
                response = requests.get(f"{BASE}/history/{prompt_id}", timeout=10)
                response.raise_for_status()
                history = response.json().get(prompt_id)
                if history is not None:
                    break
                if cancel is not None and cancel.is_set() and not interrupt_sent:
                    requests.post(BASE + "/queue", json={"delete": [prompt_id]}, timeout=10).raise_for_status()
                    requests.post(BASE + "/interrupt", json={"prompt_id": prompt_id}, timeout=10).raise_for_status()
                    interrupt_sent = True
                    queue = requests.get(BASE + "/queue", timeout=10)
                    queue.raise_for_status()
                    if not any(entry[1] == prompt_id for entry in queue.json()["queue_running"]):
                        response = requests.get(f"{BASE}/history/{prompt_id}", timeout=10)
                        response.raise_for_status()
                        history = response.json().get(prompt_id)
                        if history is None:
                            completed = True
                            raise RenderCancelled()
                        break
                time.sleep(0.25)
            else:
                raise ComfyError("The ComfyUI job timed out. See comfy/server.log.")
            completed = True
            status = history["status"]
            if status["status_str"] != "success":
                if cancel is not None and cancel.is_set():
                    raise RenderCancelled()
                errors = [item.get("exception_message", "") for kind, item in status["messages"] if kind == "execution_error"]
                error = ModelReadError if reader_failure(history) else ComfyError
                raise error(public_execution_failure(errors))
            elapsed = time.perf_counter() - started
            vgl_seconds = 0
            if not render:
                caption = history.get("outputs", {}).get("caption", {})
                if not caption.get("vgl") or not caption.get("seconds"):
                    raise ComfyError("ComfyUI returned no VGL caption.")
                prompt, vgl_seconds = caption["vgl"][0], float(caption["seconds"][0])
            output = {"prompt": prompt, "seconds": round(max(0, elapsed - vgl_seconds), 3),
                      "vgl_seconds": round(vgl_seconds, 3), "total_seconds": round(elapsed, 3)}
            if render:
                filename = history["outputs"]["8"]["images"][0]["filename"]
                if Path(filename).name != filename or not filename.startswith(prefix + "_"):
                    raise ComfyError("ComfyUI returned an unexpected output path.")
                candidate = self.output / filename
                try:
                    with Image.open(candidate) as result:
                        if result.format != "PNG":
                            raise ValueError("not PNG")
                        result.verify()
                except (OSError, ValueError, Image.DecompressionBombError) as error:
                    raise ComfyError("AI worker did not produce a valid image. Try again.") from error
                output["path"] = candidate
            return output
        except requests.RequestException as error:
            if self.process is not None and self.process.poll() is not None:
                raise ComfyError("FIBO's private GPU worker stopped during the edit. The next request will start a new worker.") from error
            raise ComfyError("The local ComfyUI backend did not respond. See comfy/server.log.") from error
        except (KeyError, IndexError, TypeError, ValueError, OSError) as error:
            raise ComfyError("AI worker did not produce a valid result. Check Studio logs and try again.") from error
        finally:
            staged.finish(completed)
