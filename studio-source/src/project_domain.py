"""Project rules shared by the document engine and storage."""
from datetime import datetime, timezone
import math
import re
import uuid

from pixel_policy import LEGACY, MAX_UPLOAD_BYTES

# Compatibility aliases for legacy callers.
MAX_PIXELS = LEGACY.pixels
MAX_UPLOAD = MAX_UPLOAD_BYTES
MAX_LAYERS = 128

class ProjectError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status

def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")

def identifier():
    return uuid.uuid4().hex

def require_id(value, length=32):
    if not isinstance(value, str) or not re.fullmatch(f"[a-f0-9]{{{length}}}", value):
        raise ProjectError("Invalid identifier.")
    return value

def name(value):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > 160:
        raise ProjectError("Name must contain 1 to 160 characters.")
    return value.strip()

def integer(value, lo, hi):
    if type(value) is not int or not lo <= value <= hi:
        raise ProjectError(f"Expected integer between {lo} and {hi}.")
    return value

def number(value, lo, hi):
    if type(value) not in (int, float) or not lo <= value <= hi or not math.isfinite(value):
        raise ProjectError(f"Expected finite number between {lo} and {hi}.")
    return value

def color(value):
    if not isinstance(value, str) or not re.fullmatch(r"#[a-fA-F0-9]{8}", value):
        raise ProjectError("Canvas background must be #RRGGBBAA.")
    return value.lower()

def boolean(value):
    if type(value) is not bool:
        raise ProjectError("Expected boolean.")
    return value

def validate_document(document, allowed):
    if not isinstance(document, dict) or set(document) != {"name", "canvas", "layers"}:
        raise ProjectError("Expected name, canvas and layers.")
    c = document["canvas"]
    if not isinstance(c, dict) or set(c) != {"width", "height", "background"}:
        raise ProjectError("Expected canvas width, height and background.")
    try:w,h=LEGACY.validate(c["width"],c["height"],"Legacy canvas")
    except ValueError as exc:raise ProjectError(str(exc)) from exc
    layers = document["layers"]
    if not isinstance(layers, list) or len(layers)>MAX_LAYERS:
        raise ProjectError("Expected up to 128 layers.")
    result=[]; seen=set()
    keys={"id","asset_id","name","x","y","width","height","rotation","opacity","visible","locked","mask_asset_id","blend_mode","crop","flip_x","flip_y","brightness","contrast","saturation","group_id"}
    for layer in layers:
        if not isinstance(layer,dict) or set(layer)-keys or not {"id","asset_id","name","x","y","width","height"}.issubset(layer):
            raise ProjectError("Invalid layer fields.")
        lid=require_id(layer["id"])
        if lid in seen:
            raise ProjectError("Duplicate layer ID.")
        seen.add(lid)
        aid=require_id(layer["asset_id"],64)
        mid=layer.get("mask_asset_id")
        if mid is not None: require_id(mid,64)
        if aid not in allowed or (mid is not None and mid not in allowed):
            raise ProjectError("Layer references an asset outside this project.")
        blend=layer.get("blend_mode","normal")
        if blend not in ("normal","multiply","screen","overlay","darken","lighten"): raise ProjectError("Unsupported blend mode.")
        crop=layer.get("crop",[0,0,1,1])
        if not isinstance(crop,list) or len(crop)!=4: raise ProjectError("Crop must be four normalized bounds.")
        crop=[number(v,0,1) for v in crop]
        if crop[2]<=crop[0] or crop[3]<=crop[1]: raise ProjectError("Crop has no area.")
        group=layer.get("group_id")
        if group is not None: require_id(group)
        result.append(dict(id=lid,asset_id=aid,name=name(layer["name"]),
            x=number(layer["x"],-100000,100000),y=number(layer["y"],-100000,100000),
            width=number(layer["width"],0.01,16384),height=number(layer["height"],0.01,16384),
            rotation=number(layer.get("rotation",0),-360,360),opacity=number(layer.get("opacity",1),0,1),
            visible=boolean(layer.get("visible",True)),locked=boolean(layer.get("locked",False)),mask_asset_id=mid,
            blend_mode=blend,crop=crop,flip_x=boolean(layer.get("flip_x",False)),flip_y=boolean(layer.get("flip_y",False)),
            brightness=number(layer.get("brightness",1),0,2),contrast=number(layer.get("contrast",1),0,2),
            saturation=number(layer.get("saturation",1),0,2),group_id=group))
    return {"name":name(document["name"]),"canvas":{"width":w,"height":h,"background":color(c["background"])},"layers":result}

