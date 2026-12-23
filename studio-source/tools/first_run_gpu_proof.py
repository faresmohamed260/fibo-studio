"""Exercise a real project-linked AI edit on the setup-owned Studio."""
from io import BytesIO
import re
import time
from uuid import uuid4


_ID = re.compile(r"[a-f0-9]{32}")
_SIZE = (256, 256)


def worker_selected_cuda(stats):
    """The pinned ComfyUI reports its selected Torch device first."""
    devices = stats.get("devices") if isinstance(stats, dict) else None
    first = devices[0] if isinstance(devices, list) and devices else None
    return (isinstance(first, dict) and first.get("type") == "cuda" and
            type(first.get("vram_total")) is int and first["vram_total"] > 0)


def _fixture():
    from PIL import Image, ImageDraw
    source = Image.new("RGB", _SIZE, "#eeeeee")
    draw = ImageDraw.Draw(source)
    draw.rectangle((48, 48, 207, 207), fill="#b53333")
    output = BytesIO()
    source.save(output, "PNG")
    return output.getvalue()


def _valid_change(before, after):
    from PIL import Image, ImageChops
    if not isinstance(after, bytes):
        return False
    try:
        with Image.open(BytesIO(after), formats=("PNG",)) as output:
            if output.size != _SIZE:
                return False
            output.load()
            with Image.open(BytesIO(before), formats=("PNG",)) as source:
                return ImageChops.difference(source.convert("RGB"), output.convert("RGB")).getbbox() is not None
    except (OSError, ValueError, Image.DecompressionBombError):
        return False


def prove_edit(probe, *, timeout=720, clock=time.monotonic, pause=time.sleep, diagnostics=None):
    """Return passing flags only for a completed job and a changed decoded PNG."""
    if type(timeout) not in (int, float) or not 0 < timeout <= 900:
        raise ValueError("Set a bounded deadline for the AI verification edit.")
    failed = {"complete": False, "image_valid": False}
    def fail(code):
        if diagnostics is not None:
            diagnostics["failure_code"] = code
        return failed
    project = probe.request("/local/projects", {
        "name": "Setup AI verification " + uuid4().hex[:8],
        "width": _SIZE[0], "height": _SIZE[1],
    }, "POST")
    project_id = project.get("id") if isinstance(project, dict) else None
    if not isinstance(project_id, str) or not _ID.fullmatch(project_id):
        return fail("project_creation_failed")
    source = _fixture()
    name = probe.upload_png(source)
    if not isinstance(name, str) or not re.fullmatch(r"[a-f0-9]{32}\.png", name):
        return fail("source_upload_failed")
    job = uuid4().hex
    queued = probe.request("/local/edit", {
        "project_id": project_id, "job_id": job, "enqueue": True, "source": name,
        "instruction": "Change the red square to blue. Keep its shape and the background unchanged.",
        "vgl_writer": "qwen", "image_count": 1,
    }, "POST")
    if not isinstance(queued, dict) or queued.get("id") != job or queued.get("state") != "pending":
        return fail("job_admission_failed")

    still_running = True
    try:
        deadline = clock() + timeout
        while clock() < deadline:
            result = probe.request("/local/render/" + job)
            if not isinstance(result, dict):
                return fail("invalid_job_status")
            if result.get("finished") is True:
                still_running = False
                if (result.get("state") != "finished" or result.get("error") or result.get("cancelled")
                        or result.get("cancelling") or result.get("batch_error") or result.get("interrupted")):
                    error=result.get("error")
                    if isinstance(error,str) and any(signature in error for signature in
                            ("hostbuf_file_reader_read failed","HostBuffer.read_file_slice failed")):
                        return fail("native_model_reader_failed")
                    return fail("job_reported_failure")
                images = result.get("images")
                path = f"/local/history/{job}/image/0"
                if (not isinstance(images, list) or len(images) != 1 or not isinstance(images[0], dict)
                        or images[0].get("image_data") != path):
                    return fail("job_output_identity_invalid")
                valid=_valid_change(source,probe.request(path))
                if not valid and diagnostics is not None:
                    diagnostics["failure_code"]="image_invalid_or_unchanged"
                return {"complete":True,"image_valid":valid}
            if result.get("state") not in ("pending", "running"):
                return fail("unexpected_job_state")
            delay = min(1, deadline - clock())
            if delay > 0:
                pause(delay)
        return fail("job_deadline_exceeded")
    finally:
        if still_running:
            try:
                probe.request("/local/cancel/" + job, method="POST")
            except Exception:
                # The installer-owned server context also stops its worker.
                pass
