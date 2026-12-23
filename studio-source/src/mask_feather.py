"""Finite-support feathering and protected masked-edit compositing."""
from pathlib import Path
import uuid
import numpy as np
from PIL import Image, ImageChops
from scipy.ndimage import gaussian_filter, maximum_filter

MAX_FEATHER=64

def radius_from(data):
    radius=data.get("mask_feather",0)
    if type(radius) is not int or not 0<=radius<=MAX_FEATHER:
        raise ValueError("Mask feather must be an integer from 0 to 64 pixels.")
    return radius

def feather(mask,radius):
    """Radius in source-image pixels; no contribution beyond the finite kernel."""
    radius_from({"mask_feather":radius})
    hard=np.asarray(mask.convert("L"))>=128
    if not radius:
        return Image.fromarray(hard.astype(np.uint8)*255)
    soft=gaussian_filter(hard.astype(np.float32),sigma=radius/3, radius=radius,mode="nearest")
    return Image.fromarray(np.rint(np.clip(soft,0,1)*255).astype(np.uint8))

def inference_mask(alpha,hard):
    # Include the full blend support, even the faintest nonzero alpha.
    return Image.fromarray(((np.asarray(alpha)>0)|(np.asarray(hard)>=128)).astype(np.uint8)*255)

def has_transparency(image):
    # Palette PNGs can carry tRNS without an A band.
    return image.convert("RGBA").getchannel("A").getextrema()[0]<255

def model_rgb(image):
    """Feed an RGB-only model the visible revision, never its hidden RGB pixels."""
    if image.mode=="RGB":return image
    rgba=image.convert("RGBA")
    if rgba.getchannel("A").getextrema()[0]==255:return rgba.convert("RGB")
    matte=Image.new("RGBA",rgba.size,(128,128,128,255))
    return Image.alpha_composite(matte,rgba).convert("RGB")

def _save_atomic(image,path):
    path=Path(path);tmp=path.parent/(uuid.uuid4().hex+".revision.tmp")
    try:
        image.save(tmp,"PNG");tmp.replace(path)
    finally:tmp.unlink(missing_ok=True)

def finish_edit(result,source,alpha=None):
    """Commit one edit to the input revision's exact canvas; preserve its matte."""
    path=Path(result["path"])
    with Image.open(path) as rendered:
        rendered=rendered.convert("RGB")
        if rendered.size!=source.size:rendered=rendered.resize(source.size,Image.Resampling.LANCZOS)
        edited=composite(source,rendered,alpha) if alpha is not None else rendered
    original=source.convert("RGBA")
    matte=original.getchannel("A")
    if matte.getextrema()[0]<255:
        edited=edited.convert("RGBA");edited.putalpha(matte)
    _save_atomic(edited,path)
    return result

def commit_cutout(path,source):
    """Segmentation changes opacity only, preserving the latest source RGB and existing alpha."""
    with Image.open(path) as detected:
        alpha=detected.convert("RGBA").getchannel("A")
    original=source.convert("RGBA")
    if alpha.size!=original.size:raise ValueError("Matte dimensions differ.")
    original.putalpha(ImageChops.multiply(alpha,original.getchannel("A")))
    _save_atomic(original,path)
    return original.getchannel("A").getextrema()[0]<255

def composite(source,generated,alpha):
    if alpha.size!=source.size:
        raise ValueError("Mask dimensions do not match source.")
    generated=generated.convert("RGB")
    if generated.size!=source.size:
        generated=generated.resize(source.size,Image.Resampling.LANCZOS)
    merged=Image.composite(generated,source.convert("RGB"),alpha)
    if has_transparency(source):merged.putalpha(source.convert("RGBA").getchannel("A"))
    return merged

def protect_result(result,source,alpha):
    """Only publish the protected output, atomically, before History is written."""
    path=Path(result["path"])
    tmp=path.parent/(uuid.uuid4().hex+".masked.tmp")
    try:
        with Image.open(path) as generated:
            merged=composite(source,generated,alpha)
        merged.save(tmp,"PNG")
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    return result

def restore_alpha(path, alpha):
    """Preserve the existing cutout matte through an RGB-only model."""
    path=Path(path)
    tmp=path.parent/(uuid.uuid4().hex+".alpha.tmp")
    try:
        with Image.open(path) as image:
            result=image.convert("RGBA")
        if alpha.size!=result.size:
            alpha=alpha.resize(result.size,Image.Resampling.LANCZOS)
        result.putalpha(alpha)
        result.save(tmp,"PNG")
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
