"""Pinokio-independent content verification for Studio's pinned payload.
No downloader, no system changes; Pinokio owns the transfer and shell steps.
"""
import hashlib
from contextlib import contextmanager
import json
import os
from pathlib import Path,PurePosixPath,PureWindowsPath
import re
import shutil
import stat
import sys
from tempfile import NamedTemporaryFile
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/"studio-source"
APP=ROOT/"app"
CACHE=ROOT/"cache"
PREPARED=ROOT/"runtime/pinokio-prepared.json"
READY=ROOT/"runtime/pinokio-ready.json"
PUBLIC=ROOT/"runtime/pinokio-public-downloads.json"
QA_FILE=ROOT/"local-qa.json"
DIGEST=re.compile(r"^[0-9a-f]{64}$")
MIRROR=re.compile(r"^https://(?:github\.com/faresmohamed260/fibo-studio-runtime-mirror/releases/download/[A-Za-z0-9_.-]+/[^/?#]+|huggingface\.co/faresmohamed260/fibo-studio-model-mirror-pilot/resolve/[a-f0-9]{40}/[^?#]+)$")

def hash_file(path):
    h=hashlib.sha256()
    with Path(path).open("rb") as stream:
        for block in iter(lambda:stream.read(2**20),b""):h.update(block)
    return h.hexdigest()

def canonical(value):
    return json.dumps(value,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode("ascii")

def ordinary(path):
    path=Path(path).absolute()
    for part in (path,*path.parents):
        try:s=part.lstat()
        except FileNotFoundError:continue
        if part.is_symlink() or getattr(s,"st_file_attributes",0)&getattr(stat,"FILE_ATTRIBUTE_REPARSE_POINT",0):
            raise ValueError("A Studio release path is redirected.")
    return path.resolve()

def owned(root,relative):
    root=ordinary(root)
    p=PurePosixPath(relative)
    if (not isinstance(relative,str) or not p.parts or p.is_absolute()
        or "\\" in relative or ":" in relative or p.as_posix()!=relative
        or any(x in (".","..") or PureWindowsPath(x).is_reserved() or x.endswith(("."," ")) for x in p.parts)):
        raise ValueError("Invalid relative release path")
    target=ordinary(root.joinpath(*p.parts))
    if not target.is_relative_to(root):raise ValueError("Release path escapes its folder")
    return target

def pin_valid(asset):
    if (not isinstance(asset,dict) or not isinstance(asset.get("sha256"),str)
        or not DIGEST.fullmatch(asset["sha256"]) or type(asset.get("bytes")) is not int or asset["bytes"]<0):
        raise ValueError("Invalid pinned file identity")
    return asset

def verified(path,asset):
    a=pin_valid(asset)
    candidate=ordinary(path)
    try:
        info=candidate.stat()
        return info.st_size==a["bytes"] and candidate.is_file() and hash_file(candidate)==a["sha256"]
    except FileNotFoundError:return False

def pending_assets(assets,cache):
    for a in assets:
        pin_valid(a)
        if not verified(owned(cache,a["sha256"]),a):yield a

def write_atomic(path,data):
    path=ordinary(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=None
    try:
        with NamedTemporaryFile(dir=path.parent,prefix=".studio-write-",delete=False) as stream:
            temp=Path(stream.name);stream.write(data)
        os.replace(temp,path)
    finally:
        if temp is not None:temp.unlink(missing_ok=True)

def copy_verified(source,target,pin):
    if verified(target,pin):return
    if not verified(source,pin):raise ValueError("Pinned source failed verification")
    target=ordinary(target)
    target.parent.mkdir(parents=True,exist_ok=True)
    tmp=None
    try:
        with NamedTemporaryFile(dir=target.parent,prefix=".studio-copy-",delete=False) as f:
            tmp=Path(f.name)
            with ordinary(source).open("rb") as src:shutil.copyfileobj(src,f,2**20)
        if not verified(tmp,pin):raise ValueError("Staged copy failed verification")
        os.replace(tmp,target)
    finally:
        if tmp is not None:tmp.unlink(missing_ok=True)

def release():
    manifest=json.loads(owned(ROOT,"release-manifest.json").read_text(encoding="utf-8"))
    static=json.loads(owned(ROOT,"app-files.json").read_text(encoding="utf-8"))
    if (manifest.get("format")!="studio-pinokio-release-v1" or manifest.get("platform")!="win32-x64"
            or hashlib.sha256(canonical(static)).hexdigest()!=manifest["studio"]["sha256"]):
        raise ValueError("Studio release manifest failed verification")
    seen=set();destinations=set()
    for a in manifest["payload"]:
        pin_valid(a)
        if a["bytes"]<=0 or a["sha256"] in seen or not MIRROR.fullmatch(a["url"]):
            raise ValueError("Unapproved or duplicate mirrored component")
        seen.add(a["sha256"])
        if not a["destinations"] or a["destination"]!=a["destinations"][0]:
            raise ValueError("Missing destination")
        for name in a["destinations"]:
            path=owned(APP,name)
            if not name.startswith("runtime/") or str(path).casefold() in destinations:
                raise ValueError("Invalid or duplicate payload destination")
            destinations.add(str(path).casefold())
    for name,a in static.items():
        pin_valid(a)
        if name.startswith(("data/","config/","logs/")) or not verified(owned(SOURCE,name),a):
            raise ValueError("Studio source integrity check failed: "+name)
    coverage=json.loads(owned(SOURCE,"docs/first-run-mirror-coverage-qa.json").read_text(encoding="utf-8"))
    rows=coverage["runtime"]+coverage["models"]+coverage["qwen_support"]
    approval={a["sha256"]:(a["bytes"],a["url"]) for a in rows}
    if len(approval)!=len(rows) or len(manifest["payload"])!=len(rows):
        raise ValueError("Approved mirror inventory is incomplete or duplicated")
    for a in manifest["payload"]:
        if approval.get(a["sha256"])!=(a["bytes"],a["url"]):
            raise ValueError("Release payload differs from approved mirror inventory")
    return manifest,static

def digest_manifest(manifest):return hashlib.sha256(canonical(manifest)).hexdigest()

def _disk(manifest,missing):
    # Both cache and app are inside the Pinokio app on the same local volume.
    need=sum(a["bytes"] for a in missing)
    for a in manifest["payload"]:
        for name in a["destinations"]:
            target=owned(APP,name)
            if not target.is_file() or target.stat().st_size!=a["bytes"]:need+=a["bytes"]
    need+=manifest["space"]["activation_bytes"]+manifest["space"]["scratch_bytes"]
    if shutil.disk_usage(ROOT).free<need:raise ValueError(f"Not enough space in the Pinokio folder; need {need:,} bytes free.")

def _prepare():
    if sys.platform!="win32":raise ValueError("This Studio release is for Windows x64")
    for marker in (PREPARED,READY,PUBLIC):ordinary(marker).unlink(missing_ok=True)
    manifest,_=release()
    ordinary(CACHE).mkdir(exist_ok=True)
    missing=list(pending_assets(manifest["payload"],CACHE))
    _disk(manifest,missing)
    # Recover from good installed copies before requesting a new download.
    for a in missing:
        target=owned(CACHE,a["sha256"])
        for name in a["destinations"]:
            installed=owned(APP,name)
            if verified(installed,a):
                copy_verified(installed,target,a);break
        if not verified(target,a):target.unlink(missing_ok=True)
    if QA_FILE.exists():
        qa=json.loads(ordinary(QA_FILE).read_text(encoding="utf-8-sig"))
        if qa.get("format")!="studio-pinokio-local-source-v1":raise ValueError("Invalid local QA source")
        inventory=json.loads(ordinary(Path(qa["inventory"])).read_text(encoding="utf-8-sig"))
        payload=ordinary(Path(qa["payload"]))
        for a in pending_assets(manifest["payload"],CACHE):
            row=inventory.get(a["sha256"])
            if not isinstance(row,dict) or row["bytes"]!=a["bytes"]:raise ValueError("Missing pinned local QA input")
            copy_verified(owned(payload,row["path"]),owned(CACHE,a["sha256"]),a)
        if list(pending_assets(manifest["payload"],CACHE)):raise ValueError("Local QA payload incomplete")
    pending=list(pending_assets(manifest["payload"],CACHE))
    print(f"Studio: {len(pending)} files remaining, {sum(a['bytes'] for a in pending):,} download bytes.",flush=True)
    write_atomic(PREPARED,canonical({"manifest_sha256":digest_manifest(manifest),"local_only":QA_FILE.exists()}))
    if not QA_FILE.exists():write_atomic(PUBLIC,b"approved public mirror downloads only")

def _bootstrap():
    manifest,_=release()
    prepared=json.loads(ordinary(PREPARED).read_text())
    if prepared!={"manifest_sha256":digest_manifest(manifest),"local_only":QA_FILE.exists()}:
        raise ValueError("Prepare this exact release again")
    if list(pending_assets(manifest["payload"],CACHE)):raise ValueError("Pinned downloads are incomplete or invalid. Run Repair.")
    python_pin=next(a for a in manifest["payload"] if "runtime/packages/private-python.nupkg" in a["destinations"])
    base=owned(APP,"runtime/python")
    with ZipFile(owned(CACHE,python_pin["sha256"])) as bundle:
        files={};total=0
        for item in bundle.infolist():
            if not item.filename.startswith("tools/") or item.is_dir():continue
            name=item.filename.removeprefix("tools/")
            if name.casefold() in files or item.flag_bits&1:raise ValueError("Invalid pinned Python package")
            target=owned(base,name)
            total+=item.file_size
            if total>256*2**20 or len(files)>12000:raise ValueError("Oversized pinned Python package")
            files[name.casefold()]=(target,item)
        if not {"python.exe","python312.dll","lib/venv/__init__.py"}<=files.keys():
            raise ValueError("Incomplete pinned Python package")
        for target,item in files.values():
            content=bundle.read(item)
            if not target.is_file() or target.stat().st_size!=len(content) or target.read_bytes()!=content:
                write_atomic(target,content)
    print("Studio: verified private Python ready.",flush=True)

@contextmanager
def app_lock():
    # The same byte-range lock as the existing managed Studio runtime.
    app=ordinary(APP)
    app.mkdir(parents=True,exist_ok=True)
    import msvcrt
    with owned(app,".fibo-setup.lock").open("a+b",buffering=0) as stream:
        stream.seek(0)
        try:msvcrt.locking(stream.fileno(),msvcrt.LK_NBLCK,1)
        except OSError as failure:raise ValueError("Close Studio or wait for installation to finish.") from failure
        try:yield
        finally:
            stream.seek(0)
            msvcrt.locking(stream.fileno(),msvcrt.LK_UNLCK,1)

def prepare():
    if sys.platform!="win32":raise ValueError("This Studio release is for Windows x64")
    with app_lock():_prepare()

def bootstrap():
    with app_lock():_bootstrap()

if __name__=="__main__":
    try:
        if sys.argv[1:] == ["prepare"]:prepare()
        elif sys.argv[1:] == ["bootstrap"]:bootstrap()
        else:raise ValueError("Invalid setup stage")
    except Exception as failure:
        print("Error: "+str(failure),file=sys.stderr,flush=True);raise SystemExit(1)
