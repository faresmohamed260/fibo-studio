"""Bounded regional outpainting; only newly exposed pixels are committed."""
from pathlib import Path
import uuid
import time
from PIL import Image, ImageChops
from mask_feather import model_rgb,has_transparency
from pixel_policy import MODERN, OUTPAINT_TILE
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter

SIDES = ("left", "top", "right", "bottom")
TILE = 512
CONTEXT = 320
OVERLAP = 96
MAX_SIDE = OUTPAINT_TILE.side
MAX_PIXELS = OUTPAINT_TILE.pixels
FEATHER = 72
DEFAULT_USER_OVERLAP = 192
MAX_USER_OVERLAP = 512
DEFAULT_INSTRUCTION = "Continue the existing photograph into the masked gray region as a seamless extension. Match the adjacent colors, exposure, texture, lighting, perspective and depth of field exactly. Continue objects crossing the border naturally. Do not introduce unrelated subjects, frames, borders, or abrupt transitions; do not alter the existing scene."

def geometry(size, sides):
    if not isinstance(sides, dict) or set(sides) != set(SIDES):
        raise ValueError("Specify left, top, right and bottom expansion in pixels.")
    if any(type(v) is not int or v < 0 for v in sides.values()) or not any(sides.values()):
        raise ValueError("Expansion must use non-negative whole pixels, with at least one side greater than zero.")
    l,t,r,b = (sides[k] for k in SIDES)
    w,h = size
    expanded=MODERN.validate(w+l+r,h+t+b,"Expanded workspace canvas")
    return expanded,(l,t,l+w,t+h)

def model_size(width, height):
    return tuple((max(OUTPAINT_TILE.minimum,n)+OUTPAINT_TILE.stride-1)//OUTPAINT_TILE.stride*OUTPAINT_TILE.stride for n in (width,height))

def normalize_overlap(value, source_size):
    """Explicit user context stays local, with the previous adaptive default for old clients."""
    if value is None:
        return None
    if not isinstance(value, dict) or set(value)!=set(SIDES)|{"linked"} or type(value["linked"]) is not bool:
        raise ValueError("Invalid overlap settings.")
    w,h=source_size
    limits={side:max(1,min(MAX_USER_OVERLAP,(w if side in ("left","right") else h)//2)) for side in SIDES}
    if value["linked"]:
        limits=dict.fromkeys(SIDES,min(limits.values()))
    if any(type(value[k]) is not int or not 1<=value[k]<=limits[k] for k in SIDES):
        raise ValueError("Overlap must be within the local context range for this source.")
    if value["linked"] and len({value[k] for k in SIDES})!=1:
        raise ValueError("Linked overlap values must match.")
    return dict(value)

def feather_for(context):
    return max(1,round(context*0.375))

def plan_regions(size, source_box, overlap=None):
    """Grow sides as continuous strips when possible; split only when required.
    Each tuple is (new target rectangle, local inference crop)."""
    w,h=size
    l,t,r,b=source_box
    # Side order provides known context for the corners of the horizontal strips.
    for side, axis, edge, stop, sign, start, end, depth in (
        ("left",0,l,0,-1,t,b,r-l), ("right",0,r,w,1,t,b,r-l),
        ("top",1,t,0,-1,0,w,b-t), ("bottom",1,b,h,1,0,w,b-t)):
        while edge != stop:
            thickness=min(TILE,abs(stop-edge))
            nxt=edge+sign*thickness
            lo,hi=sorted((edge,nxt))
            # Use substantial local context, not the entire original depth.
            context=overlap[side] if overlap is not None else min(CONTEXT,max(64,depth//2))
            normal0=max(0,lo-(context if sign>0 else 0))
            normal1=min((w,h)[axis],hi+(context if sign<0 else 0))
            normal_size=model_size(normal1-normal0,256)[0]
            along_limit=min(MAX_SIDE, (MAX_PIXELS//normal_size)//16*16)
            # If the entire strip fits, use one pass. Otherwise allow overlap
            # along the split direction so the next strip sees its neighbor.
            chunk=end-start if model_size(end-start,256)[0]<=along_limit else max(16,along_limit-2*OVERLAP)
            for pos in range(start,end,chunk):
                endpos=min(end,pos+chunk)
                along0=max(start,pos-OVERLAP)
                along1=min(end,endpos+OVERLAP)
                if axis==0:
                    target=(lo,pos,hi,endpos)
                    crop=(normal0,along0,normal1,along1)
                else:
                    target=(pos,lo,endpos,hi)
                    crop=(along0,normal0,along1,normal1)
                dims=model_size(crop[2]-crop[0],crop[3]-crop[1])
                if max(dims)>MAX_SIDE or dims[0]*dims[1]>MAX_PIXELS:
                    raise RuntimeError("Regional scheduler exceeded inference budget.")
                yield target,crop,feather_for(context) if overlap is not None else FEATHER
            edge=nxt
            depth+=thickness

def plan(size, source_box, overlap=None):
    return ((target,crop) for target,crop,feather in plan_regions(size,source_box,overlap))

def regions(size, source_box, overlap=None):
    return (target for target,crop in plan(size,source_box,overlap))

def region_count(size, box, overlap=None):
    return sum(1 for _ in plan(size,box,overlap))

def crop_for(size, target):
    w,h=size;x0,y0,x1,y1=target
    return max(0,x0-CONTEXT),max(0,y0-CONTEXT),min(w,x1+CONTEXT),min(h,y1+CONTEXT)

def tile_input(canvas, known, target, crop_box=None):
    x0,y0,x1,y1=crop_box or crop_for(canvas.size,target)
    crop=canvas.crop((x0,y0,x1,y1))
    existing=known.crop((x0,y0,x1,y1))
    if not existing.getbbox():
        raise RuntimeError("Outpainting region has no image context.")
    mw,mh=model_size(*crop.size)
    patch=Image.new("RGB",(mw,mh),(128,128,128))
    patch.paste(crop,(0,0))
    mask=Image.new("L",(mw,mh),255)
    mask.paste(ImageChops.invert(existing),(0,0))
    tx,ty,rx,by=target
    return patch,mask,(tx-x0,ty-y0,rx-x0,by-y0)

def seam_match(generated, reference, mask, local, feather=FEATHER):
    """Transfer the discrepancy measured on known context into new pixels only.
    The correction fades into the generated region. No original pixel is changed."""
    gen=np.asarray(generated,dtype=np.float32)
    ref=np.asarray(reference,dtype=np.float32)
    known=np.asarray(mask)==0
    dist,nearest=distance_transform_edt(~known,return_indices=True)
    ny,nx=nearest
    delta=(ref-gen)*known[...,None]
    # Normalized smoothing avoids mixing masked gray values into the correction.
    weight=gaussian_filter(known.astype(np.float32),sigma=5)
    smooth=gaussian_filter(delta,sigma=(5,5,0))/np.maximum(weight[...,None],1e-6)
    x0,y0,x1,y1=local
    sl=np.s_[y0:y1,x0:x1]
    d=dist[sl]
    sy,sx=ny[sl],nx[sl]
    raw=delta[sy,sx]
    low=smooth[sy,sx]
    # Keep fine texture only at the immediate border, then use a smooth
    # photometric correction. Smoothstep reaches zero at the far edge.
    detail=np.exp(-np.maximum(0,d-1)/2.5)[...,None]
    t=np.clip((d-1)/feather,0,1)
    fade=(1-t*t*(3-2*t))[...,None]
    matched=gen[sl]+fade*(low+(raw-low)*detail)
    # Avoid a one-pixel discontinuity even where the model changed the
    # reference structure: anchor the first pixel to its known neighbor.
    anchor=(.8*np.exp(-np.maximum(0,d-1)/1.3))[...,None]
    matched=matched*(1-anchor)+ref[sy,sx]*anchor
    return Image.fromarray(np.rint(np.clip(matched,0,255)).astype(np.uint8))

def render(source, sides, infer, output_dir, seed, cancelled, progress=None, *, overlap=None):
    """infer receives only a bounded local crop, not the expanded full image."""
    from comfy_backend import RenderCancelled, ComfyError
    size,box=geometry(source.size,sides)
    overlap=normalize_overlap(overlap,source.size)
    start=time.perf_counter()
    output=Path(output_dir)/f"edit-{seed}-{uuid.uuid4().hex[:10]}_00001_.png"
    temp=output.with_suffix(".outpaint.tmp")
    try:
        canvas=Image.new("RGB",size,(128,128,128))
        known=Image.new("L",size,0)
        canvas.paste(model_rgb(source),box[:2])
        known.paste(255,box)
        totals={"seconds":0.0,"vgl_seconds":0.0}
        first=None
        count=region_count(size,box,overlap)
        for index,(target,crop_box,feather) in enumerate(plan_regions(size,box,overlap)):
            if cancelled is not None and cancelled.is_set():
                raise RenderCancelled()
            patch,mask,local=tile_input(canvas,known,target,crop_box)
            if progress: progress(index+1,count,patch.size,target)
            result=infer(patch,mask,index)
            path=Path(result["path"])
            try:
                with Image.open(path) as image:
                    if image.size!=patch.size:
                        raise ComfyError(f"Regional output has unexpected size {image.size}; expected {patch.size}.")
                    pixels=seam_match(image.convert("RGB"),patch,mask,local,feather)
                canvas.paste(pixels,target[:2])
                known.paste(255,target)
            finally:
                path.unlink(missing_ok=True)
            if first is None: first=dict(result)
            for key in totals: totals[key]+=result[key]
        if cancelled is not None and cancelled.is_set(): raise RenderCancelled()
        # Keep all original pixels (including RGB underneath translucent/transparent pixels)
        # byte-for-byte in the protected source rectangle; only the new region is opaque.
        if has_transparency(source):
            canvas=canvas.convert("RGBA");canvas.paste(source.convert("RGBA"),box[:2])
        else:
            canvas.paste(source.convert("RGB"),box[:2])
        canvas.save(temp,format="PNG")
        temp.replace(output)
        return {**first,**{k:round(v,3) for k,v in totals.items()},
                "total_seconds":round(time.perf_counter()-start,3),"path":output,"regions":count}
    except (MemoryError,OverflowError,OSError) as error:
        output.unlink(missing_ok=True)
        raise ComfyError(f"Unable to allocate or save expanded canvas: {error}") from error
    finally:
        temp.unlink(missing_ok=True)
