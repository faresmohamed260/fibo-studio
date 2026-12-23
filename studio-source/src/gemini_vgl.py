"""Route VGL writing to the selected Studio provider."""
from comfy_backend import ComfyError, RenderCancelled
from studio_secrets import gemini_key

def available():
    return bool(gemini_key())

def writer_from(data):
    value = data.get("vgl_writer", "qwen")
    if value == "gemini": value = "qwen"
    if value not in ("off", "qwen", "gemini-cloud"):
        raise ValueError("Unknown VGL writer.")
    return value

def write_caption(mode, instruction, seed, images=(), mask=None, inspiration=None, cancel=None, *, backend=None, provider='qwen'):
    if cancel is not None and cancel.is_set():
        raise RenderCancelled()
    if backend is None:
        raise ComfyError("Local ComfyUI VGL backend is not configured.")
    return backend.write_vgl(images, seed, mask, instruction, mode=mode,
                             inspiration=inspiration, cancel=cancel, **({"provider": provider} if provider == "gemini-cloud" else {}))

def render_with_writer(render, writer, mode, instruction, seed, *, backend=None, generated_caption="", images=(), mask=None, inspiration=None, cancel=None):
    """Use the selected writer, or reuse its internally generated caption within a batch."""
    writer = writer_from({"vgl_writer": writer})
    written = None
    caption = generated_caption if writer != "off" else ""
    if writer != "off" and not caption:
        written = write_caption(mode, instruction, seed, images, mask, inspiration, cancel, backend=backend, provider=writer)
        caption = written["json_instruction"]
    if not caption:
        caption = instruction.strip() or "Create a new composition inspired by the reference image."
    result = render(caption)
    if written:
        result["vgl_seconds"] += written["seconds"]
        result["total_seconds"] += written["seconds"]
        result["vgl_writer"] = writer
        result["vgl_model"] = written["model"]
    else:
        result["vgl_writer"] = writer
        result["vgl_model"] = {"qwen":"Qwen INT8 ConvRot (cached VGL)", "gemini-cloud":"Gemini (cached VGL)"}.get(writer)
    return result
