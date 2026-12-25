"""Bounded portable editable snapshots; no extraction of archive paths."""
import hashlib,io,json,os,uuid,zipfile
from PIL import Image,ImageColor
from project_store import ProjectError,validate_document,require_id,name,now,MAX_PIXELS,LEGACY_FORMAT
from document_engine import composite
from pixel_policy import LEGACY, PixelLimitError, checked_image
LIMIT=128*1024*1024
MAX_RAW=256*1024*1024
MAX_ASSETS=512

def package(store,pid):
    with store.connection() as c:
        store.require_format(c,pid,LEGACY_FORMAT)
        p=store._get(c,pid)
        assets=[dict(a) for a in c.execute("SELECT a.*,pa.name FROM assets a JOIN project_assets pa ON a.id=pa.asset_id WHERE pa.project_id=? ORDER BY a.id",(pid,))]
        if len(assets)>MAX_ASSETS or sum(a["bytes"] for a in assets)>LIMIT:raise ProjectError("Project exceeds portable package limits.",413)
        manifest={"format":"fibo-project","version":1,"document":validate_document(p["document"],{a["id"] for a in assets}),"assets":[{k:a[k] for k in ("id","name","width","height","bytes")} for a in assets]}
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,"w",compression=zipfile.ZIP_STORED) as z:
        z.writestr("manifest.json",json.dumps(manifest,ensure_ascii=False).encode())
        for a in manifest["assets"]:
            data=(store.blobs/(a["id"]+".png")).read_bytes()
            if len(data)!=a["bytes"] or hashlib.sha256(data).hexdigest()!=a["id"]:raise ProjectError("Project asset corrupt.",500)
            z.writestr("assets/"+a["id"]+".png",data)
            if buf.tell()>LIMIT:raise ProjectError("Package exceeds 128 MiB.",413)
    if buf.tell()>LIMIT:raise ProjectError("Package exceeds 128 MiB.",413)
    return buf.getvalue()

def unpack(store,data):
    if not 0<len(data)<=LIMIT:raise ProjectError("Package exceeds 128 MiB or is empty.",413)
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            items=z.infolist();names=[x.filename for x in items]
            if len(items)>MAX_ASSETS+1 or len(set(names))!=len(names) or sum(x.file_size for x in items)>MAX_RAW:raise ProjectError("Invalid package size or duplicate files.")
            if "manifest.json" not in names or z.getinfo("manifest.json").file_size>2*1024*1024:raise ProjectError("Missing or oversized manifest.")
            m=json.loads(z.read("manifest.json"))
            if not isinstance(m,dict) or set(m)!={"format","version","document","assets"} or m["format"]!="fibo-project" or type(m["version"]) is not int or m["version"]!=1:raise ProjectError("Unsupported package.")
            if not isinstance(m["assets"],list) or len(m["assets"])>MAX_ASSETS:raise ProjectError("Invalid asset list.")
            blobs={};meta={}
            for a in m["assets"]:
                if not isinstance(a,dict) or set(a)!={"id","name","width","height","bytes"}:raise ProjectError("Invalid asset metadata.")
                aid=require_id(a["id"],64);name(a["name"])
                if aid in blobs:raise ProjectError("Duplicate asset.")
                key="assets/"+aid+".png"
                if key not in names:raise ProjectError("Missing asset.")
                b=z.read(key)
                if type(a["bytes"]) is not int or len(b)!=a["bytes"] or hashlib.sha256(b).hexdigest()!=aid:raise ProjectError("Asset checksum mismatch.")
                with checked_image(io.BytesIO(b), LEGACY, "Legacy package asset") as im:
                    if type(a["width"]) is not int or type(a["height"]) is not int or im.format!="PNG" or im.mode!="RGBA" or im.size!=(a["width"],a["height"]) or getattr(im,"n_frames",1)!=1:raise ProjectError("Invalid asset image.")
                    im.load()
                blobs[aid]=b;meta[aid]=a
            if set(names)!={"manifest.json",*("assets/"+a+".png" for a in blobs)}:raise ProjectError("Unexpected archive entries.")
            doc=validate_document(m["document"],set(blobs))
    except PixelLimitError as e:raise ProjectError(str(e)) from e
    except (zipfile.BadZipFile,ValueError,TypeError,KeyError,RuntimeError,OSError,Image.DecompressionBombError) as e:raise ProjectError("Invalid project package.") from e
    with store.connection(True) as c:
        pid=store._insert(c,doc);t=now()
        for aid,b in blobs.items():
            a=meta[aid];path=store.blobs/(aid+".png")
            if path.exists():
                if hashlib.sha256(path.read_bytes()).hexdigest()!=aid:raise ProjectError("Existing asset corrupt.",500)
            else:
                tmp=store.blobs/(uuid.uuid4().hex+".tmp")
                try:
                    with tmp.open("xb") as f:f.write(b);f.flush();os.fsync(f.fileno())
                    os.replace(tmp,path)
                finally:tmp.unlink(missing_ok=True)
            c.execute("INSERT OR IGNORE INTO assets VALUES(?,?,?,?,?)",(aid,a["width"],a["height"],len(b),t))
            c.execute("INSERT INTO project_assets VALUES(?,?,?,?)",(pid,aid,a["name"],t))
        return store._get(c,pid)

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