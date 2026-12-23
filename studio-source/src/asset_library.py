"""Independent, persistent user-saved assets. No project or History ownership."""
import io
import hashlib
import tempfile
import zipfile
import asyncio
import json
import os
import re
import shutil
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from aiohttp import web
from PIL import Image, ImageOps

MAX_UPLOAD = 24 * 1024 * 1024
MAX_PIXELS = 32_000_000
ID = re.compile(r"[0-9a-f]{32}")
UPLOAD = re.compile(r"[0-9a-f]{32}\.png")

def name_from(value):
    if not isinstance(value, str):
        raise ValueError("Asset name must be text.")
    name = value.strip()
    if not 1 <= len(name) <= 120 or any(ord(c) < 32 for c in name):
        raise ValueError("Enter an asset name of 1 to 120 characters.")
    return name

def now():
    return datetime.now(timezone.utc).isoformat()

from workspace_media import input_path, result_path, workspace_source, publish, private_folder


def working_marker(uploads, filename):
    return Path(uploads) / ".layer-inputs" / filename

def copy_layer_input(source, uploads):
    """Private working input; keep the UUID upload path for existing projects.

    Publish its provenance marker before the image so concurrent inventory
    requests cannot expose a transient duplicate. This is not a deletion flag.
    """
    return workspace_source(source, uploads)

class AssetStore:
    def __init__(self, root, uploads):
        self.root = Path(root)
        self.uploads = Path(uploads)
        self.root.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()

    def directory(self, aid):
        if not isinstance(aid, str) or not ID.fullmatch(aid):
            raise FileNotFoundError("Asset not found.")
        path = self.root / aid
        if not path.is_dir() or not (path / "asset.json").is_file():
            raise FileNotFoundError("Asset not found.")
        return path

    def _metadata(self, path):
        return json.loads((path / "asset.json").read_text(encoding="utf-8"))

    def list(self):
        with self.lock:
            assets = [self._metadata(path) for path in self.root.iterdir()
                      if ID.fullmatch(path.name) and path.is_dir() and (path / "asset.json").is_file()]
            return sorted(assets, key=lambda a: (a["updated"], a["id"]), reverse=True)

    def get(self, aid):
        with self.lock:
            return self._metadata(self.directory(aid))

    def create(self, source, name, *, original_png=False):
        name = name_from(name)
        aid = uuid.uuid4().hex
        pending = self.root / (".pending-" + aid)
        with self.lock:
            pending.mkdir()
            try:
                with Image.open(source) as original:
                    if original.width * original.height > MAX_PIXELS:
                        raise ValueError("Image exceeds 32 megapixels.")
                    if original_png and original.format == "PNG":
                        original.load()
                        os.link(source, pending / "image.png")
                        image = original.convert("RGBA")
                    else:
                        image = ImageOps.exif_transpose(original).convert("RGBA")
                        path = pending / "image.png"
                        image.save(path, "PNG")
                        stable = publish(path, private_folder(self.uploads, "inputs"), move=True)
                        os.link(stable, path)
                    width, height = image.size
                    image.thumbnail((384,384), Image.Resampling.LANCZOS)
                    image.save(pending / "thumb.png", "PNG")
                ts = now()
                record = dict(id=aid, name=name, width=width, height=height,
                              bytes=(pending / "image.png").stat().st_size, created=ts, updated=ts)
                (pending / "asset.json").write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
                pending.rename(self.root / aid)
                return record
            finally:
                if pending.exists():
                    shutil.rmtree(pending)

    def rename(self, aid, name):
        name = name_from(name)
        with self.lock:
            path = self.directory(aid)
            record = self._metadata(path)
            record.update(name=name, updated=now())
            tmp = path / ("." + uuid.uuid4().hex + ".tmp")
            try:
                tmp.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
                os.replace(tmp, path / "asset.json")
            finally:
                tmp.unlink(missing_ok=True)
            return record

    def delete(self, aid):
        with self.lock:
            path = self.directory(aid)
            removed = self.root / (".deleted-" + aid)
            path.rename(removed)
            shutil.rmtree(removed)

    def import_source(self, aid):
        """Independent layer input; removing the library entry cannot break layers."""
        with self.lock:
            path = self.directory(aid) / "image.png"
            name = copy_layer_input(path, self.uploads)
            return {"source": name, **self._metadata(path.parent)}

    def image(self, aid, thumb=False):
        with self.lock:
            path = self.directory(aid)
            return path / ("thumb.png" if thumb else "image.png"), self._metadata(path)

class ExistingMedia:
    def __init__(self, uploads, outputs, cache):
        self.roots = {"upload": Path(uploads), "output": Path(outputs)}
        self.cache = Path(cache)
        self.cache.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.hidden_file = self.cache.parent / "hidden-media.json"

    def hidden(self):
        try:
            return set(json.loads(self.hidden_file.read_text(encoding="utf-8")))
        except FileNotFoundError:
            return set()

    def forget_hidden(self, aid):
        with self.lock:
            hidden = self.hidden()
            if aid not in hidden:
                return
            hidden.discard(aid)
            tmp = self.hidden_file.with_suffix(".tmp")
            try:
                tmp.write_text(json.dumps(sorted(hidden)), encoding="utf-8")
                os.replace(tmp, self.hidden_file)
            finally:
                tmp.unlink(missing_ok=True)

    def delete_file(self, kind, filename):
        with self.lock:
            path = self.path(kind, filename)
            stat = path.stat()
            key = hashlib.sha256(f"{kind}:{filename}:{stat.st_size}:{stat.st_mtime_ns}".encode()).hexdigest()
            # Original is actually unlinked. Generated thumbnail is not retained.
            path.unlink()
            working_marker(self.roots[kind], filename).unlink(missing_ok=True)
            (self.cache / (key + ".png")).unlink(missing_ok=True)
            self.forget_hidden(kind + ":" + filename)
            return {"removed": True, "retained_file": False, "bytes": stat.st_size}


    def path(self, kind, filename):
        if kind not in self.roots or not isinstance(filename, str):
            raise FileNotFoundError("Image not found.")
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,240}\.png", filename):
            raise FileNotFoundError("Image not found.")
        root = self.roots[kind].resolve()
        path = result_path(root, filename) if kind == "output" else root / filename
        allowed_parent = private_folder(root, "results") if kind == "output" and path.parent != root else root
        if path.is_symlink() or not path.is_file() or path.resolve().parent != allowed_parent.resolve():
            raise FileNotFoundError("Image not found.")
        return path

    def metadata(self, kind, filename):
        path = self.path(kind, filename)
        stat = path.stat()
        with Image.open(path) as image:
            if image.format != "PNG":
                raise ValueError("Not a PNG image.")
            width, height = image.size
        return {"id": kind + ":" + filename, "kind": kind, "filename": filename,
                "name": ("Upload " + path.stem[:8] if kind == "upload" else path.stem),
                "width": width, "height": height, "bytes": stat.st_size,
                "updated": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat()}

    def list(self):
        result = []
        with self.lock:
            hidden = self.hidden()
        for kind, root in self.roots.items():
            for path in root.glob("*.png"):
                if kind + ":" + path.name in hidden:
                    continue
                if working_marker(root, path.name).is_file():
                    continue
                try:
                    result.append(self.metadata(kind, path.name))
                except (OSError, ValueError, Image.DecompressionBombError):
                    continue
        return sorted(result, key=lambda a: (a["updated"], a["id"]), reverse=True)

    def thumb(self, kind, filename):
        path = self.path(kind, filename)
        stat = path.stat()
        key = hashlib.sha256(f"{kind}:{filename}:{stat.st_size}:{stat.st_mtime_ns}".encode()).hexdigest()
        target = self.cache / (key + ".png")
        if target.is_file():
            return target
        # Generate only requested thumbnails; never load the entire gallery into memory.
        with self.lock:
            if target.is_file():
                return target
            pending = self.cache / (key + ".tmp")
            try:
                with Image.open(path) as image:
                    image.thumbnail((384,384), Image.Resampling.LANCZOS)
                    image.convert("RGBA").save(pending, "PNG")
                os.replace(pending, target)
            finally:
                pending.unlink(missing_ok=True)
        return target

    def source(self, kind, filename):
        path = self.path(kind, filename)
        # Keep independent working copies of both uploads and outputs.
        with self.lock:
            name = copy_layer_input(path, self.roots["upload"])
        return {"source": name}

class AssetAPI:
    def __init__(self, studio, store, *, jobs_busy):
        self._jobs_busy = jobs_busy
        self.studio, self.store = studio, store
        self.media = ExistingMedia(store.uploads, studio.asset_history_root.parent, store.root / ".thumb-cache")
        self.favorites_path = store.root / "favorites.json"
        self.favorites_lock = threading.RLock()
        self.albums_path = store.root / "albums.json"
        self.albums_lock = threading.RLock()

    def register(self, app):
        base = "/local/assets"
        one = base + "/{aid:[0-9a-f]{32}}"
        app.add_routes([
            web.get(base, self.list), web.post(base + "/upload", self.upload),
            web.get(base + "/inventory", self.inventory),
            web.get(base + "/favorites", self.favorites),
            web.put(base + "/favorites", self.favorite),
            web.get(base + "/albums", self.albums),
            web.post(base + "/albums", self.album_create),
            web.patch(base + "/albums/{album:[0-9a-f]{32}}", self.album_update),
            web.delete(base + "/albums/{album:[0-9a-f]{32}}", self.album_delete),
            web.delete(base + "/existing/{collection:upload|output}/{filename}", self.existing_delete),
            web.post(base + "/batch-delete", self.batch_delete),
            web.post(base + "/batch-download", self.batch_download),
            web.get(base + "/existing/{collection:upload|output}/{filename}/{kind:image|thumb|download}", self.existing_image),
            web.post(base + "/existing/{collection:upload|output}/{filename}/source", self.existing_source),
            web.post(base + "/save", self.save),
            web.patch(one, self.rename), web.delete(one, self.delete),
            web.get(one + "/{kind:image|thumb|download}", self.image),
            web.post(one + "/source", self.source),
        ])

    async def call(self, fn, *args, status=200, **kwargs):
        import asyncio
        try:
            result = await asyncio.to_thread(fn, *args, **kwargs)
            return web.json_response(result, status=status, headers={"Cache-Control": "no-store"})
        except FileNotFoundError as e:
            return web.json_response({"error": str(e)}, status=404)
        except (ValueError, OSError, Image.DecompressionBombError) as e:
            return web.json_response({"error": str(e)}, status=400)

    async def list(self, request):
        return await self.call(self.store.list)

    async def inventory(self, request):
        return await self.call(self.media.list)

    def read_favorites(self):
        with self.favorites_lock:
            try:
                return set(json.loads(self.favorites_path.read_text(encoding="utf-8")))
            except FileNotFoundError:
                return set()

    def write_favorites(self, ids):
        tmp = self.favorites_path.with_suffix(".tmp")
        try:
            tmp.write_text(json.dumps(sorted(ids)), encoding="utf-8")
            os.replace(tmp, self.favorites_path)
        finally:
            tmp.unlink(missing_ok=True)

    def visible_favorites(self):
        result = []
        for aid in self.read_favorites():
            try:
                self.resolve_selected(aid)
                result.append(aid)
            except (OSError, ValueError):
                continue
        return sorted(result)

    def set_favorite(self, aid, enabled):
        if not isinstance(aid, str) or len(aid)>260 or type(enabled) is not bool:
            raise ValueError("Invalid favorite request.")
        with self.favorites_lock:
            if enabled:
                self.resolve_selected(aid)
            ids = self.read_favorites()
            if enabled:
                ids.add(aid)
            else:
                ids.discard(aid)
            self.write_favorites(ids)
        return {"id": aid, "favorite": enabled}

    async def favorites(self, request):
        return await self.call(self.visible_favorites)

    async def favorite(self, request):
        try:
            data = await request.json()
            if not isinstance(data, dict) or set(data) != {"id","favorite"}:
                raise ValueError("Choose an image and favorite state.")
            return await self.call(self.set_favorite, data["id"], data["favorite"])
        except (ValueError, TypeError) as e:
            return web.json_response({"error":str(e)}, status=400)

    def read_albums(self):
        try:
            return json.loads(self.albums_path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return {}

    def write_albums(self, albums):
        tmp = self.albums_path.with_suffix(".tmp")
        try:
            tmp.write_text(json.dumps(albums, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, self.albums_path)
        finally:
            tmp.unlink(missing_ok=True)

    def album_name(self, albums, name, skip=None):
        name = name_from(name)
        if any(a["name"].casefold() == name.casefold() for key, a in albums.items() if key != skip):
            raise ValueError("An album with this name already exists.")
        return name

    def list_albums(self):
        with self.albums_lock:
            records = self.read_albums()
            visible = set()
            for aid in {i for a in records.values() for i in a["ids"]}:
                try:
                    self.resolve_selected(aid)
                    visible.add(aid)
                except (OSError, ValueError):
                    continue
            return sorted([{**a, "ids": [i for i in a["ids"] if i in visible], "cover": a.get("cover") if a.get("cover") in visible and a.get("cover") in a["ids"] else None} for a in records.values()],
                          key=lambda a: (a["name"].casefold(), a["id"]))

    def create_album(self, data):
        if not isinstance(data, dict) or not set(data) <= {"name", "ids"} or "name" not in data:
            raise ValueError("Choose an album name.")
        ids = self.selection({"ids": data["ids"]}) if "ids" in data and data["ids"] != [] else []
        with self.albums_lock:
            albums = self.read_albums()
            name = self.album_name(albums, data["name"])
            for aid in ids:
                self.resolve_selected(aid)
            key = uuid.uuid4().hex
            record = {"id": key, "name": name, "ids": ids, "created": now(), "updated": now()}
            albums[key] = record
            self.write_albums(albums)
            return record

    def update_album(self, key, data):
        if not isinstance(data, dict) or set(data) not in ({"name"}, {"add"}, {"remove"}, {"cover"}, {"move", "direction"}):
            raise ValueError("Choose an album action.")
        with self.albums_lock:
            albums = self.read_albums()
            if key not in albums:
                raise FileNotFoundError("Album not found.")
            a = albums[key]
            if "name" in data:
                a["name"] = self.album_name(albums, data["name"], key)
            elif "add" in data:
                ids = self.selection({"ids": data["add"]})
                for aid in ids:
                    self.resolve_selected(aid)
                a["ids"] = list(dict.fromkeys(a["ids"] + ids))
            elif "cover" in data:
                cover = data["cover"]
                if cover is not None:
                    if not isinstance(cover, str) or cover not in a["ids"]:
                        raise ValueError("Choose an image in the album.")
                    self.resolve_selected(cover)
                a["cover"] = cover
            elif "move" in data:
                aid, direction = data["move"], data["direction"]
                if not isinstance(aid, str) or aid not in a["ids"] or direction not in ("earlier","later"):
                    raise ValueError("Invalid reorder action.")
                self.resolve_selected(aid)
                visible = []
                for i in a["ids"]:
                    try:
                        self.resolve_selected(i)
                        visible.append(i)
                    except (OSError, ValueError):
                        continue
                index = visible.index(aid)
                other = index + (-1 if direction == "earlier" else 1)
                if 0 <= other < len(visible):
                    x, y = a["ids"].index(aid), a["ids"].index(visible[other])
                    a["ids"][x], a["ids"][y] = a["ids"][y], a["ids"][x]
            else:
                ids = set(self.selection({"ids": data["remove"]}))
                a["ids"] = [i for i in a["ids"] if i not in ids]
                if a.get("cover") in ids:
                    a["cover"] = None
            a["updated"] = now()
            self.write_albums(albums)
            return a

    def delete_album(self, key):
        with self.albums_lock:
            albums = self.read_albums()
            if key not in albums:
                raise FileNotFoundError("Album not found.")
            del albums[key]
            self.write_albums(albums)
            return {"deleted": True}

    async def albums(self, request):
        return await self.call(self.list_albums)

    async def album_create(self, request):
        try:
            return await self.call(self.create_album, await request.json(), status=201)
        except (ValueError, TypeError) as e:
            return web.json_response({"error": str(e)}, status=400)

    async def album_update(self, request):
        try:
            return await self.call(self.update_album, request.match_info["album"], await request.json())
        except (ValueError, TypeError) as e:
            return web.json_response({"error": str(e)}, status=400)

    async def album_delete(self, request):
        return await self.call(self.delete_album, request.match_info["album"])

    async def existing_delete(self, request):
        async with self.studio.history_lock:
            if self.render_busy():
                return web.json_response({"error":"Finish or cancel active renders before deleting media."},status=409)
            return await self.call(self.delete_existing, request.match_info["collection"], request.match_info["filename"])

    @staticmethod
    def selection(data):
        if not isinstance(data, dict) or set(data) != {"ids"}:
            raise ValueError("Choose assets.")
        ids = data["ids"]
        if not isinstance(ids, list) or not 1 <= len(ids) <= 1000 or any(not isinstance(i, str) or len(i)>260 for i in ids):
            raise ValueError("Choose 1 to 1000 assets.")
        return list(dict.fromkeys(ids))

    def resolve_selected(self, aid):
        if ID.fullmatch(aid):
            path, asset = self.store.image(aid)
            return path, asset["name"] + ".png"
        kind, sep, filename = aid.partition(":")
        if not sep or kind not in ("upload", "output"):
            raise ValueError("Invalid asset ID.")
        if aid in self.media.hidden():
            raise FileNotFoundError("Image has been removed from the library.")
        return self.media.path(kind, filename), filename

    def render_busy(self):
        return self._jobs_busy()

    def clean_memberships(self, aid):
        with self.favorites_lock:
            ids=self.read_favorites()
            if aid in ids:
                ids.discard(aid);self.write_favorites(ids)
        with self.albums_lock:
            albums=self.read_albums();changed=False
            for a in albums.values():
                if aid in a["ids"] or a.get("cover")==aid:
                    a["ids"]=[i for i in a["ids"] if i!=aid]
                    if a.get("cover")==aid:a["cover"]=None
                    a["updated"]=now();changed=True
            if changed:self.write_albums(albums)

    @staticmethod
    def contains_filename(value, filename):
        if isinstance(value,str):
            return filename in value
        if isinstance(value,list):
            return any(AssetAPI.contains_filename(v,filename) for v in value)
        if isinstance(value,dict):
            return any(AssetAPI.contains_filename(v,filename) for v in value.values())
        return False

    def delete_existing(self, kind, filename):
        # Hold the same write transaction used by workspace saves, so a file
        # cannot disappear between snapshot validation and its commit.
        with self.studio.project_store.connection(True) as c:
            media_path = self.media.path(kind,filename)
            for row in c.execute("SELECT snapshot FROM studio_workspace_revisions"):
                if self.contains_filename(json.loads(row[0]),filename):
                    raise ValueError("This image is used by a saved project or its revisions. Delete the project or keep the image.")
            updates=[]
            for path in self.studio.asset_history_root.glob("*.json"):
                run=json.loads(path.read_text(encoding="utf-8"))
                visible=[i for i in run.get("images",[]) if not i.get("removed")]
                if kind=="upload":
                    if visible and (self.contains_filename(run.get("settings",{}),filename) or any(self.contains_filename(i.get("settings",{}),filename) for i in visible)):
                        raise ValueError("This image is an input to saved History. Delete the dependent results first.")
                else:
                    matched=[i for i in visible if i.get("filename")==filename]
                    if matched:
                        original=json.loads(json.dumps(run))
                        for i in matched:i["removed"]=True
                        updates.append((path,original,run,path.stat()))
            written=[]
            try:
                for path,original,run,stat in updates:
                    self.studio.save_history(run,stat)
                    written.append((original,stat))
                result=self.media.delete_file(kind,filename)
            except OSError:
                if media_path.exists():
                    for original,stat in reversed(written):self.studio.save_history(original,stat)
                raise
        self.clean_memberships(kind+":"+filename)
        return result

    def delete_saved(self, aid):
        self.store.delete(aid)
        self.clean_memberships(aid)
        return {"removed": True, "retained_file": False}

    def remove_selected(self, ids):
        removed, errors = [], []
        for aid in ids:
            try:
                self.resolve_selected(aid)
                if ID.fullmatch(aid):
                    self.delete_saved(aid)
                else:
                    kind, _, filename = aid.partition(":")
                    self.delete_existing(kind, filename)
                removed.append(aid)
            except (OSError, ValueError) as e:
                errors.append({"id": aid, "error": str(e)})
        return {"removed": removed, "errors": errors}

    async def batch_delete(self, request):
        try:
            ids=self.selection(await request.json())
            async with self.studio.history_lock:
                if self.render_busy():
                    return web.json_response({"error":"Finish or cancel active renders before deleting media."},status=409)
                return await self.call(self.remove_selected, ids)
        except (ValueError, TypeError) as e:
            return web.json_response({"error": str(e)}, status=400)

    def zip_selected(self, ids, file):
        # Hold saved-asset lock while reading; use disk-backed ZIP, no huge memory buffer.
        with self.store.lock:
            entries = [self.resolve_selected(aid) for aid in ids]
            if sum(path.stat().st_size for path, _ in entries) > 2 * 1024**3:
                raise ValueError("Batch exceeds 2 GB. Download smaller selections.")
            used = set()
            with zipfile.ZipFile(file, "w", compression=zipfile.ZIP_STORED, allowZip64=True) as z:
                for path, label in entries:
                    label = re.sub(r'[^\w. -]', '_', label).strip(" .") or "image.png"
                    stem = Path(label).stem[:100]
                    name, i = stem + ".png", 2
                    while name.casefold() in used:
                        name = f"{stem} ({i}).png"
                        i += 1
                    used.add(name.casefold())
                    z.write(path, name)
        file.seek(0)

    async def batch_download(self, request):
        try:
            ids = self.selection(await request.json())
        except (ValueError, TypeError) as e:
            return web.json_response({"error": str(e)}, status=400)
        with tempfile.TemporaryFile(mode="w+b", dir=self.store.root) as file:
            try:
                await asyncio.to_thread(self.zip_selected, ids, file)
            except (OSError, ValueError) as e:
                return web.json_response({"error": str(e)}, status=400)
            response = web.StreamResponse(headers={"Content-Type":"application/zip",
                "Content-Disposition":'attachment; filename="fibo-assets.zip"', "Cache-Control":"no-store"})
            response.content_length = file.seek(0, 2)
            file.seek(0)
            await response.prepare(request)
            while chunk := await asyncio.to_thread(file.read, 1024*1024):
                await response.write(chunk)
            await response.write_eof()
            return response

    async def existing_image(self, request):
        collection, filename, kind = (request.match_info[k] for k in ("collection", "filename", "kind"))
        try:
            path = await asyncio.to_thread(self.media.thumb if kind == "thumb" else self.media.path, collection, filename)
        except (OSError, ValueError, Image.DecompressionBombError):
            raise web.HTTPNotFound()
        headers = {"Cache-Control": "private, no-cache"}
        if kind == "download":
            headers["Content-Disposition"] = "attachment; filename*=UTF-8''" + quote(filename, safe="")
        return web.FileResponse(path, headers=headers)

    async def existing_source(self, request):
        return await self.call(self.media.source, request.match_info["collection"], request.match_info["filename"])

    async def upload(self, request):
        try:
            reader = await request.multipart()
            field = await reader.next()
            if field is None or field.name != "file":
                raise ValueError("Choose an image.")
            filename = (field.filename or "Untitled").replace("\\", "/").split("/")[-1]
            name = name_from(Path(filename).stem[:120] or "Untitled")
            data = bytearray()
            while chunk := await field.read_chunk():
                data.extend(chunk)
                if len(data) > MAX_UPLOAD:
                    raise ValueError("Image upload exceeds 24 MB.")
            return await self.call(self.store.create, io.BytesIO(data), name, status=201)
        except (ValueError, OSError) as e:
            return web.json_response({"error": str(e)}, status=400)

    async def save(self, request):
        try:
            data = await request.json()
            if not isinstance(data, dict):
                raise ValueError("Expected an asset request.")
            name = name_from(data.get("name"))
            if set(data) == {"name", "source"}:
                source = data["source"]
                if not isinstance(source, str) or not UPLOAD.fullmatch(source):
                    raise ValueError("Invalid layer source.")
                return await self.call(self.store.create, input_path(self.store.uploads, source), name,
                                       original_png=True, status=201)
            if set(data) == {"name", "history_id", "index"}:
                aid, index = data["history_id"], data["index"]
                if not isinstance(aid, str) or not ID.fullmatch(aid) or type(index) is not int or index < 0:
                    raise ValueError("Invalid saved result.")
                # Resolve the trusted History record, not a caller-provided path.
                history = self.studio.asset_history_root
                async with self.studio.history_lock:
                    run = self.studio.read_history(history / (aid + ".json"))
                    if not run or index >= len(run["images"]) or run["images"][index].get("removed"):
                        raise FileNotFoundError("Result not found.")
                    source = self.studio.saved_image_path(run["images"][index]["filename"])
                    return await self.call(self.store.create, source, name, original_png=True, status=201)
            raise ValueError("Choose a saved result or layer.")
        except FileNotFoundError as e:
            return web.json_response({"error": str(e)}, status=404)
        except (ValueError, TypeError, OSError) as e:
            return web.json_response({"error": str(e)}, status=400)

    async def rename(self, request):
        try:
            data = await request.json()
            if not isinstance(data, dict) or set(data) != {"name"}:
                raise ValueError("Enter an asset name.")
            return await self.call(self.store.rename, request.match_info["aid"], data["name"])
        except (ValueError, TypeError) as e:
            return web.json_response({"error": str(e)}, status=400)

    async def delete(self, request):
        return await self.call(self.delete_saved, request.match_info["aid"])

    async def source(self, request):
        return await self.call(self.store.import_source, request.match_info["aid"])

    async def image(self, request):
        kind = request.match_info["kind"]
        try:
            path, asset = self.store.image(request.match_info["aid"], kind == "thumb")
        except FileNotFoundError:
            raise web.HTTPNotFound()
        headers = {"Cache-Control": "private, no-cache"}
        if kind == "download":
            headers["Content-Disposition"] = "attachment; filename=\"asset.png\"; filename*=UTF-8''" + quote(asset["name"] + ".png", safe="")
        return web.FileResponse(path, headers=headers)
