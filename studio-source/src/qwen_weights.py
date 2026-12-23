"""Qwen vision processor and shared ComfyUI INT8 weight loader."""
import json
from pathlib import Path
import torch
import torch.nn as nn
import comfy_kitchen as ck
from safetensors import safe_open
from transformers import AutoTokenizer, Qwen3VLProcessor, AutoImageProcessor, AutoVideoProcessor

from paths import WORKSPACE, CACHE
QWEN = WORKSPACE / "models" / "text_encoders" / "qwen3vl_4b_int8_convrot.safetensors"
DTYPE = torch.bfloat16

class ConvRotLinear(nn.Module):
    def __init__(self, weight, scale, metadata, bias=False):
        super().__init__()
        if metadata["format"] != "int8_tensorwise":
            raise ValueError(metadata)
        self.register_buffer("weight", weight)
        self.register_buffer("scale", scale)
        self.convrot = metadata.get("convrot", False)
        self.groupsize = metadata.get("convrot_groupsize", 256)
        self.in_features = weight.shape[1]
        self.out_features = weight.shape[0]
        if bias: self.bias = nn.Parameter(torch.empty(weight.shape[0], device="meta", dtype=DTYPE))

    def forward(self, value):
        result = ck.int8_linear(value, self.weight, self.scale, out_dtype=value.dtype,
                              convrot=self.convrot, convrot_groupsize=self.groupsize)
        return result + self.bias if hasattr(self, "bias") else result

def load_int8(model, path, names, tied_head=False):
    state = {}
    expected = set(model.state_dict())
    with safe_open(path, framework="pt", device="cpu") as weights:
        keys = set(weights.keys())
        for key in sorted(keys):
            if key.endswith((".comfy_quant", ".weight_scale", ".comfy_attention.config")):
                continue
            if not key.endswith(".weight") or key.removesuffix(".weight") + ".comfy_quant" not in keys:
                name, = names(key)
                if name not in expected:
                    raise ValueError(f"Unrecognized weight {key} -> {name}")
                state[name] = weights.get_tensor(key).to(DTYPE)
                continue
            base = key.removesuffix(".weight")
            metadata = json.loads(bytes(weights.get_tensor(base + ".comfy_quant").tolist()))
            weight = weights.get_tensor(key)
            scale = weights.get_tensor(base + ".weight_scale")
            destinations = names(base)
            if base.endswith(".embed_tokens"):
                # The lookup uses subsets of rows in ComfyUI. Dequantize once on CPU
                # in chunks for Transformers' weight-aware embedding implementation.
                parts = []
                for start in range(0, weight.shape[0], 2048):
                    stop = start + 2048
                    part = ck.backends.eager.quantization.dequantize_int8_convrot_weight(
                        weight[start:stop], scale[start:stop], metadata["convrot_groupsize"]
                    )
                    parts.append(part.to(DTYPE))
                state[destinations[0] + ".weight"] = torch.cat(parts)
            else:
                for name, data, gain in zip(destinations, weight.chunk(len(destinations)), scale.chunk(len(destinations)), strict=True):
                    module = model.get_submodule(name)
                    if not isinstance(module, nn.Linear):
                        raise ValueError(f"Expected a bias-free linear layer for {key} -> {name}")
                    model.set_submodule(name, ConvRotLinear(data.contiguous(), gain.contiguous(), metadata, module.bias is not None))
    if tied_head and "lm_head.weight" in expected and "model.language_model.embed_tokens.weight" in state:
        state["lm_head.weight"] = state["model.language_model.embed_tokens.weight"]
    result = model.load_state_dict(state, strict=False, assign=True)
    missing = [key for key in result.missing_keys if not any(
        key.endswith("." + suffix) and isinstance(model.get_submodule(key.rsplit(".", 1)[0]), ConvRotLinear)
        for suffix in ("scale", "weight")
    )]
    if missing or result.unexpected_keys:
        raise ValueError(f"{path.name}: missing={missing}, unexpected={result.unexpected_keys}")
    return model.eval()

def make_processor():
    tok = AutoTokenizer.from_pretrained(CACHE, local_files_only=True)
    image = AutoImageProcessor.from_pretrained(CACHE, local_files_only=True)
    video = AutoVideoProcessor.from_pretrained(CACHE, local_files_only=True)
    return Qwen3VLProcessor(image_processor=image, tokenizer=tok, video_processor=video)

