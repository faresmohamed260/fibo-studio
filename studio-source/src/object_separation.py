"""Experimental selection extraction with independent reconstruction support.

The source is immutable. The extraction matte is not the reconstruction mask:
expanding the latter must not enlarge the movable foreground asset.
"""
from pathlib import Path
import json, math
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, binary_fill_holes
from decomposition import Engine

def prepare_masks(matte, radius=8, threshold=4, fill_holes=False):
    if type(radius) is not int or not 0<=radius<=64:raise ValueError("Removal margin must be 0–64 pixels.")
    if type(threshold) is not int or not 0<=threshold<=254:raise ValueError("Invalid matte threshold.")
    a=np.asarray(matte.convert("L")).copy()
    a[a<=threshold]=0
    support=a>0
    if not support.any():raise ValueError("Selection is empty.")
    if fill_holes:support=binary_fill_holes(support)
    if radius:support=binary_dilation(support,iterations=radius)
    return Image.fromarray(a), support

def extract(source, matte):
    if source.size!=matte.size:raise ValueError("Matte dimensions do not match source.")
    rgba=source.convert("RGBA")
    # Respect existing source transparency.
    from PIL import ImageChops
    rgba.putalpha(ImageChops.multiply(rgba.getchannel("A"),matte.convert("L")))
    bounds=rgba.getbbox()
    if bounds is None:raise ValueError("Empty extracted layer.")
    return rgba.crop(bounds), bounds[:2]

def compose(background,foreground,position):
    out=background.convert("RGBA")
    out.alpha_composite(foreground,position)
    return out

def separate(engine,source,matte,radius=8,threshold=4,fill_holes=False):
    # RGB-only background synthesis is intentionally limited to opaque sources.
    source=source.convert("RGBA")
    if source.getchannel("A").getextrema()!=(255,255):raise ValueError("Experimental removal accepts opaque source images only.")
    if source.size!=matte.size:raise ValueError("Matte dimensions do not match source.")
    matte,support=prepare_masks(matte,radius,threshold,fill_holes)
    foreground,position=extract(source,matte)
    background=engine.inpaint(source.convert("RGB"),support,context_margin=8)
    if not isinstance(background, Image.Image):
        raise ValueError("Reconstruction failed: expected an RGB image.")
    if background.mode != "RGB" or background.size != source.size:
        raise ValueError("Reconstruction failed: background mode or dimensions do not match the source.")
    if not np.array_equal(np.asarray(background)[~support],np.asarray(source.convert("RGB"))[~support]):
        raise ValueError("Reconstruction failed: pixels outside the removal support changed.")
    return foreground,position,background,Image.fromarray(support.astype(np.uint8)*255)


def region_bounds(box,size,margin_fraction=.12):
    """Crop a detected object with context, without scaling the source."""
    w,h=size
    if len(box)!=4 or not all(math.isfinite(float(x)) for x in box):
        raise ValueError("Invalid object box.")
    x1,y1,x2,y2=map(float,box)
    if x2<=x1 or y2<=y1:raise ValueError("Empty object box.")
    margin=max(12,round(max(x2-x1,y2-y1)*margin_fraction))
    bounds=(max(0,math.floor(x1)-margin),max(0,math.floor(y1)-margin),
            min(w,math.ceil(x2)+margin),min(h,math.ceil(y2)+margin))
    if bounds[2]<=bounds[0] or bounds[3]<=bounds[1]:raise ValueError("Empty object crop.")
    return bounds

def assess_refinement(coarse,refined):
    """Reject unrelated or collapsed mattes. This is a guard, not semantic proof."""
    if coarse.size!=refined.size:raise ValueError("Matte dimensions differ.")
    a=np.asarray(coarse.convert("L"))>127
    b=np.asarray(refined.convert("L"))>4
    area=int(a.sum());new=int(b.sum())
    intersection=int((a&b).sum())
    ratio=new/max(1,area)
    purity=intersection/max(1,new)
    coverage=intersection/max(1,area)
    # Thin/hollow objects legitimately occupy substantially less than a
    # SAM mask that included interiors; don't require near-unity IoU.
    ok=bool(area and new and .25<=ratio<=1.6 and purity>=.65 and coverage>=.25)
    return dict(accepted=ok,area_ratio=ratio,purity=purity,coverage=coverage)

def select_refined_matte(coarse,refined):
    stats=assess_refinement(coarse,refined)
    return (refined if stats["accepted"] else coarse).copy(),stats
