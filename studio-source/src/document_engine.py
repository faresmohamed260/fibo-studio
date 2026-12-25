"""Pure document mutations and deterministic CPU compositing."""
import copy
import math
from PIL import Image, ImageChops, ImageEnhance, ImageOps, ImageColor
from project_domain import ProjectError, identifier, require_id, number, validate_document
from pixel_policy import LEGACY, checked_image

EDITABLE={"name","x","y","width","height","rotation","opacity","visible","locked","mask_asset_id","asset_id","blend_mode","crop","flip_x","flip_y","brightness","contrast","saturation","group_id"}

def apply_actions(document, actions, assets):
    if not isinstance(actions,list) or not 1<=len(actions)<=256:
        raise ProjectError("Expected 1 to 256 document actions.")
    doc=copy.deepcopy(document); layers=doc["layers"]
    def selected(ids):
        if not isinstance(ids,list) or not ids or len(ids)!=len(set(map(str,ids))):
            raise ProjectError("Choose distinct layer IDs.")
        ids=[require_id(i) for i in ids]
        found=[l for l in layers if l["id"] in ids]
        if len(found)!=len(ids): raise ProjectError("Layer not found.",404)
        return found
    def unlocked(rows):
        if any(l.get("locked",False) for l in rows): raise ProjectError("Unlock selected layers first.",409)
    def fields(a,required,optional=()):
        if not set(required)<=set(a) or set(a)-set(required)-set(optional)-{"op"}: raise ProjectError("Invalid action fields.")
    for a in actions:
        if not isinstance(a,dict): raise ProjectError("Invalid action.")
        op=a.get("op")
        if op=="rename":
            fields(a,["name"]);doc["name"]=a["name"]
        elif op=="canvas":
            fields(a,["values"]);v=a["values"]
            if not isinstance(v,dict) or set(v)-{"width","height","background"}: raise ProjectError("Invalid canvas settings.")
            doc["canvas"].update(v)
        elif op=="add":
            fields(a,["asset_id"],["id","name","x","y","width","height"])
            aid=require_id(a["asset_id"],64)
            if aid not in assets: raise ProjectError("Asset not in project.",404)
            aw,ah=assets[aid]["width"],assets[aid]["height"]
            layers.append(dict(id=a.get("id",identifier()),asset_id=aid,name=a.get("name","Image"),
                width=a.get("width",aw),height=a.get("height",ah),
                x=a.get("x",0),y=a.get("y",0)))
        elif op=="update":
            fields(a,["ids","values"]);rows=selected(a["ids"]);v=a["values"]
            if not isinstance(v,dict) or set(v)-EDITABLE: raise ProjectError("Invalid layer settings.")
            if set(v)-{"locked","visible"}: unlocked(rows)
            for l in rows:l.update(copy.deepcopy(v))
        elif op=="move":
            fields(a,["ids","dx","dy"]);rows=selected(a["ids"]);unlocked(rows)
            dx,dy=number(a["dx"],-100000,100000),number(a["dy"],-100000,100000)
            for l in rows:l["x"]+=dx;l["y"]+=dy
        elif op=="scale":
            fields(a,["ids","factor"]);rows=selected(a["ids"]);unlocked(rows)
            f=number(a["factor"],.01,100)
            x=min(l["x"] for l in rows);y=min(l["y"] for l in rows)
            for l in rows:
                l["x"]=x+(l["x"]-x)*f;l["y"]=y+(l["y"]-y)*f;l["width"]*=f;l["height"]*=f
        elif op=="duplicate":
            fields(a,["ids"]);rows=selected(a["ids"]);group_map={}
            for l in rows:
                new=copy.deepcopy(l);new["id"]=identifier();new["name"]=l["name"][:155]+" copy";new["locked"]=False
                if new.get("group_id"):new["group_id"]=group_map.setdefault(new["group_id"],identifier())
                layers.insert(layers.index(l)+1,new)
        elif op=="delete":
            fields(a,["ids"]);rows=selected(a["ids"]);unlocked(rows)
            layers[:]=[l for l in layers if l not in rows]
        elif op=="reorder":
            fields(a,["ids"]);rows=selected(a["ids"])
            if len(rows)!=len(layers): raise ProjectError("Reorder requires every layer ID.")
            lookup={l["id"]:l for l in layers}
            if any(l.get("locked") and a["ids"].index(l["id"])!=i for i,l in enumerate(layers)): raise ProjectError("Locked layer order cannot change.",409)
            layers[:]=[lookup[i] for i in a["ids"]]
        elif op in ("group","ungroup"):
            fields(a,["ids"]);rows=selected(a["ids"]);unlocked(rows)
            group=identifier() if op=="group" else None
            if op=="group" and len(rows)<2:raise ProjectError("Select at least two layers.")
            for l in rows:l["group_id"]=group
        else: raise ProjectError("Unsupported document action.")
        doc=validate_document(doc,set(assets));layers=doc["layers"]
    return doc

def _load(path):
    try:
        with checked_image(path, LEGACY, "Legacy composition asset") as im: return im.convert("RGBA")
    except (OSError,ValueError,KeyError) as exc:raise ProjectError("Referenced image cannot be read.",500) from exc

def _blend(base,source,mode):
    if mode=="normal":return Image.alpha_composite(base,source)
    b,s=base.convert("RGB"),source.convert("RGB")
    ops={"multiply":ImageChops.multiply,"screen":ImageChops.screen,"overlay":ImageChops.overlay,"darken":ImageChops.darker,"lighten":ImageChops.lighter}
    rgb=Image.composite(ops[mode](b,s),s,base.getchannel("A"))
    rgb.putalpha(source.getchannel("A"))
    return Image.alpha_composite(base,rgb)

def composite(doc,paths,selected=None,transparent=False):
    c=doc["canvas"];w,h=c["width"],c["height"]
    try:LEGACY.validate(w,h,"Legacy composition")
    except ValueError as exc:raise ProjectError(str(exc)) from exc
    output=Image.new("RGBA",(w,h),(0,0,0,0) if transparent else ImageColor.getcolor(c["background"],"RGBA"))
    for l in doc["layers"]:
        if (selected is not None and l["id"] not in selected) or not l["visible"] or l["opacity"]==0:continue
        src=_load(paths[l["asset_id"]])
        if l["mask_asset_id"]:
            m=_load(paths[l["mask_asset_id"]]).resize(src.size,Image.Resampling.BILINEAR)
            mask=ImageChops.multiply(m.convert("L"),m.getchannel("A"))
            src.putalpha(ImageChops.multiply(src.getchannel("A"),mask))
        cw,ch=src.size;a,b,d,e=l["crop"]
        crop=(math.floor(a*cw),math.floor(b*ch),max(math.floor(a*cw)+1,math.ceil(d*cw)),max(math.floor(b*ch)+1,math.ceil(e*ch)))
        src=src.crop(crop)
        if l["flip_x"]:src=ImageOps.mirror(src)
        if l["flip_y"]:src=ImageOps.flip(src)
        if any(l[k]!=1 for k in ("brightness","contrast","saturation")):
            alpha=src.getchannel("A");rgb=src.convert("RGB")
            for enhancer,k in [(ImageEnhance.Brightness,"brightness"),(ImageEnhance.Contrast,"contrast"),(ImageEnhance.Color,"saturation")]:
                if l[k]!=1:rgb=enhancer(rgb).enhance(l[k])
            rgb.putalpha(alpha);src=rgb
        if l["opacity"]!=1:src.putalpha(src.getchannel("A").point(lambda p:round(p*l["opacity"])))
        lw,lh=l["width"],l["height"];cx,cy=l["x"]+lw/2,l["y"]+lh/2
        rad=math.radians(l["rotation"]);co,si=math.cos(rad),math.sin(rad)
        extx=(abs(co)*lw+abs(si)*lh)/2;exty=(abs(si)*lw+abs(co)*lh)/2
        x0,y0=max(0,math.floor(cx-extx)),max(0,math.floor(cy-exty))
        x1,y1=min(w,math.ceil(cx+extx)),min(h,math.ceil(cy+exty))
        if x0>=x1 or y0>=y1:continue
        sx,sy=src.width/lw,src.height/lh
        affine=(co*sx,si*sx,((x0-cx)*co+(y0-cy)*si+lw/2)*sx,
                -si*sy,co*sy,(-(x0-cx)*si+(y0-cy)*co+lh/2)*sy)
        if l["rotation"]%360==0 and lw==src.width and lh==src.height and l["x"]==int(l["x"]) and l["y"]==int(l["y"]):
            # Identity-placement path avoids premultiplied resampling roundoff.
            tile=src.crop((x0-int(l["x"]),y0-int(l["y"]),x1-int(l["x"]),y1-int(l["y"])))
        else:
            tile=src.transform((x1-x0,y1-y0),Image.Transform.AFFINE,affine,Image.Resampling.BICUBIC,fillcolor=(0,0,0,0))
        result=_blend(output.crop((x0,y0,x1,y1)),tile,l["blend_mode"])
        output.paste(result,(x0,y0))
    return output