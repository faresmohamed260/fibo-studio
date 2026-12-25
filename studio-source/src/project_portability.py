"""Render image exports from existing legacy project snapshots."""
import io
from PIL import Image,ImageColor
from project_store import ProjectError
from document_engine import composite


def export_image(store,pid,rev,selected,fmt,quality,matte,individual=False):
    rev,doc,paths=store.snapshot(pid,rev)
    if selected is not None and not selected<={l["id"] for l in doc["layers"]}:raise ProjectError("Layer not found.",404)
    if individual:
        if selected is None or len(selected)!=1:raise ProjectError("Select exactly one layer.")
        doc["layers"]=[{**l,"visible":True} for l in doc["layers"] if l["id"] in selected]
    im=composite(doc,paths,selected,transparent=selected is not None)
    b=io.BytesIO()
    if fmt=="jpeg":
        bg=Image.new("RGBA",im.size,ImageColor.getcolor(matte,"RGBA"));bg.alpha_composite(im);bg.convert("RGB").save(b,"JPEG",quality=quality,subsampling=0)
    else:im.save(b,"PNG")
    return rev,b.getvalue()