"""Local weight adapter for the FIBO 2.0 Space's Diffusers pipeline."""
import os
import re
import sys
import time
from pathlib import Path

from paths import ROOT, CACHE
MODELS = ROOT.parent / "Workspace" / "models"
VENDOR = ROOT / "runtime" / "vendor"
sys.path.insert(0, str(VENDOR))
os.environ.setdefault("HF_HOME", str(CACHE / "hf"))
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import torch
from safetensors import safe_open
from transformers import AutoConfig, Qwen3VLModel
from qwen_weights import QWEN, load_int8, make_processor
from diffusers import AutoencoderKLFlux2, FlowMatchEulerDiscreteScheduler
from diffusers.models.transformers.transformer_bria_fibo2 import BriaFibo2Transformer2DModel
from diffusers.pipelines.bria_fibo2.pipeline_bria_fibo2 import BriaFibo2Pipeline

DTYPE = torch.bfloat16
CUDA = torch.device("cuda")
TURBO = MODELS / "diffusion_models" / "fibo2_edit_turbo_int8_convrot.safetensors"
VAE = MODELS / "vae" / "flux2-vae.safetensors"

def transformer_names(name):
    if ".attention." in name and ".cross_attention." not in name and ".self_attention." not in name:
        name = name.replace(".attention.q_norm", ".attention.norm_q")
        name = name.replace(".attention.k_norm", ".attention.norm_k")
        name = name.replace(".attention.out", ".attention.to_out.0")
    if name.endswith(".to_out"):
        name += ".0"
    if name.endswith(".qkv"):
        return tuple(name.removesuffix("qkv") + part for part in ("to_q", "to_k", "to_v"))
    if name.endswith(".to_kv"):
        return tuple(name.removesuffix("to_kv") + part for part in ("to_k", "to_v"))
    if name.endswith(".w13"):
        return (name.removesuffix("w13") + "w1", name.removesuffix("w13") + "w3")
    return (name,)

class LocalFibo2(BriaFibo2Pipeline):
    def _get_text_image_fonts(self):
        from diffusers.pipelines.bria_fibo2.text_images import load_font
        if self._text_image_fonts is None:
            fonts = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"
            self._text_image_fonts = [load_font(str(fonts / name)) for name in ("segoeui.ttf", "arial.ttf")
                                      if (fonts / name).exists()]
        return self._text_image_fonts

    def _get_qwen_prompt_embeds(self, *args, **kwargs):
        self.active.activate(self.text_encoder)
        return super()._get_qwen_prompt_embeds(*args, **kwargs)

    def prepare_image_latents(self, *args, **kwargs):
        self.active.activate(self.vae)
        return super().prepare_image_latents(*args, **kwargs)

    @property
    def _execution_device(self):
        return CUDA

class ActiveModel:
    """Keep one heavyweight component on the GPU at a time."""
    def __init__(self):
        self.current = None

    def activate(self, model):
        if self.current is model:
            return
        if self.current is not None:
            self.current.to("cpu")
            torch.cuda.empty_cache()
        self.current = model
        if model is not None:
            model.to(CUDA)

def load_pipeline():
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is required to run this local FIBO build.")
    torch.set_num_threads(min(12, os.cpu_count() or 1))
    config = AutoConfig.from_pretrained(CACHE, local_files_only=True)
    config.text_config.use_cache = False
    with torch.device("meta"):
        transformer = BriaFibo2Transformer2DModel()
        vae = AutoencoderKLFlux2()
    # Transformers builds rotary embeddings alongside the model. Keep those small,
    # nonpersistent buffers on CPU even while model parameters start on meta.
    from accelerate import init_empty_weights
    with init_empty_weights():
        text = Qwen3VLModel(config)
    print("Loading FIBO transformer", flush=True)
    load_int8(transformer, TURBO, transformer_names)
    print("Loading Qwen vision encoder", flush=True)
    load_int8(text, QWEN, lambda name: (name.removeprefix("model."),))
    print("Loading VAE", flush=True)
    with safe_open(VAE, framework="pt", device="cpu") as weights:
        vae.load_state_dict({key: weights.get_tensor(key).to(DTYPE) if weights.get_tensor(key).is_floating_point()
                             and not key.startswith("bn.") else weights.get_tensor(key) for key in weights.keys()}, assign=True)
    vae.eval()
    scheduler = FlowMatchEulerDiscreteScheduler(use_dynamic_shifting=True, base_shift=1.15, max_shift=1.15)
    pipe = LocalFibo2(transformer=transformer, scheduler=scheduler, vae=vae, text_encoder=text, processor=make_processor())
    pipe.active = ActiveModel()
    transformer.register_forward_pre_hook(lambda model, args: pipe.active.activate(model))
    vae_decode = vae.decode

    def decode(*args, **kwargs):
        pipe.active.activate(vae)
        return vae_decode(*args, **kwargs)

    vae.decode = decode
    pipe.set_progress_bar_config(disable=True)
    return pipe

@torch.inference_mode()
def edit(pipe, prompt, images, *, seed=42, steps=4, mask=None, width=None, height=None):
    # CPU-seeded noise makes edits reproducible within this runtime.
    started = time.perf_counter()
    try:
        result = pipe(prompt=prompt, image=images[0] if len(images) == 1 else images,
                      mask=mask, num_inference_steps=steps, guidance_scale=1.0,
                      generator=torch.Generator(device="cpu").manual_seed(seed),
                      width=width, height=height).images[0]
        torch.cuda.synchronize()
        return result, time.perf_counter() - started
    finally:
        pipe.active.activate(None)

