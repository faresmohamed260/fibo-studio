"""Turn Studio's real /health response into install capability checks."""

_FIELDS = {
    "generate": ("generation_ready", "generate", "Check the FIBO checkpoint, text encoder, and VAE."),
    "edit": ("edit_ready", "edit", "Check the FIBO checkpoint, text encoder, and VAE."),
    # Outpainting uses the same Edit admission path and model in Studio.
    "outpaint": ("edit_ready", "edit", "Repair the local image-editing runtime before using Outpaint."),
    "remove_background": ("background_removal_ready", "background", "Check the BiRefNet model and worker nodes."),
    "upscale": ("upscale_ready", "upscale", "Check the pinned Kandinsky GGUF files and worker node."),
    "smart_selection": ("segmentation_ready", "segmentation", "Check the SAM checkpoint and private AI Python."),
}


def studio_capabilities(health):
    """Read live worker flags without mistaking a running server for a ready tool."""
    if not isinstance(health, dict):
        health = {}
    reasons = health.get("readiness_reasons")
    reasons = reasons if isinstance(reasons, dict) else {}
    def capability(on, reason, guidance):
        if on is True:
            return {"ready": True}
        detail = reasons.get(reason)
        return {"ready": False, "repair": f"{detail.strip()} {guidance}" if isinstance(detail, str) and detail.strip() else guidance}
    states = {tag: capability(health.get(flag), reason, guidance)
              for tag, (flag, reason, guidance) in _FIELDS.items()}
    writers = health.get("vgl_writers")
    writers = writers if isinstance(writers, dict) else {}
    states["local_prompt"] = capability(writers.get("qwen"), "qwen",
                                        "Check the Qwen encoder, processor files, and local workflow node.")
    return states
