"""Project routes, mounted behind Studio's existing LAN middleware."""
import asyncio
import io
from aiohttp import web
from project_domain import ProjectError, MAX_UPLOAD

class ProjectAPI:
    def __init__(self, store, *, workspace_store, history_import=None):
        self.store=store;self.history_import=history_import
        self.render_lock=asyncio.Semaphore(1)
        self.studio_workspaces=workspace_store

    def register(self, app):
        base="/local/projects"
        project=base+"/{pid:[0-9a-f]{32}}"
        app.add_routes([
            web.get(base,self.list),web.post(base,self.create),
            web.get(base+"/studio",self.studio_list),web.post(base+"/studio",self.studio_create),
            web.get(project+"/studio",self.studio_get),web.put(project+"/studio",self.studio_save),
            web.patch(project+"/studio",self.studio_rename),web.post(project+"/studio/trash",self.studio_trash),web.post(project+"/studio/restore",self.studio_restore),
            web.get(project,self.legacy(self.get)),web.put(project,self.legacy(self.save)),
            web.post(project+"/archive",self.legacy(self.archive)),web.post(project+"/unarchive",self.legacy(self.unarchive)),
            web.post(project+"/duplicate",self.legacy(self.duplicate)),
            web.get(project+"/revisions",self.legacy(self.revisions)),web.post(project+"/restore",self.legacy(self.restore)),
            web.post(project+"/actions",self.legacy(self.actions)),web.get(project+"/history-state",self.legacy(self.history_state)),
            web.post(project+"/undo",self.legacy(self.undo)),web.post(project+"/redo",self.legacy(self.redo)),
            web.get(project+"/composite",self.legacy(self.composite)),
            web.get(project+"/export",self.legacy(self.export_image)),web.get(project+"/package",self.legacy(self.package)),
            web.post(base+"/import-package",self.import_package),web.post(project+"/import-history",self.legacy(self.import_history)),
            web.get(project+"/assets",self.legacy(self.assets)),web.post(project+"/assets",self.legacy(self.upload)),
            web.get(project+r"/assets/{aid:[0-9a-f]{64}}",self.legacy(self.asset)),
        ])

    def legacy(self, handler):
        """Prevent legacy routes from reading or mutating a Studio document."""
        async def guarded(request):
            await asyncio.to_thread(self.studio_workspaces.require_legacy,
                                    request.match_info["pid"])
            return await handler(request)
        return guarded

    async def export_image(self,r):
        import re
        from project_store import require_id,integer
        from project_portability import export_image
        q=r.query;fmt=q.get("format","png");matte=q.get("matte","#ffffff")
        if q.get("scope","composite") not in ("composite","layer") or fmt not in ("png","jpeg") or not re.fullmatch(r"#[0-9a-fA-F]{6}",matte):raise ProjectError("Invalid export options.")
        try:
            rev=int(q["revision"]) if "revision" in q else None
            quality=integer(int(q.get("quality","95")),1,100)
        except ValueError:raise ProjectError("Invalid export options.")
        selected={require_id(x) for x in q["layers"].split(",")} if "layers" in q else None
        async with self.render_lock:
            rev,data=await asyncio.to_thread(export_image,self.store,r.match_info["pid"],rev,selected,fmt,quality,matte,q.get("scope")=="layer")
        return web.Response(body=data,content_type="image/"+fmt,headers={"Cache-Control":"no-store","X-Project-Revision":str(rev)})

    async def package(self,r):
        from project_portability import package
        async with self.render_lock:data=await asyncio.to_thread(package,self.store,r.match_info["pid"])
        return web.Response(body=data,content_type="application/zip",headers={"Cache-Control":"no-store","Content-Disposition":"attachment; filename=project.fibo.zip"})

    async def import_package(self,r):
        from project_portability import unpack,LIMIT
        reader=await r.multipart();field=await reader.next()
        if field is None or field.name!="file":raise ProjectError("Choose a project package.")
        data=bytearray()
        while chunk:=await field.read_chunk():
            data.extend(chunk)
            if len(data)>LIMIT:raise ProjectError("Package exceeds 128 MiB.",413)
        async with self.render_lock:return await self.call(unpack,self.store,bytes(data),status=201)

    async def import_history(self,r):
        from project_store import require_id,integer
        if self.history_import is None:raise ProjectError("History is unavailable.",503)
        d=await self.json(r,("run_id","index","expected_revision","request_id"))
        require_id(d["run_id"]);require_id(d["request_id"]);integer(d["index"],0,10000)
        return await self.history_import(r.match_info["pid"],d)

    async def json(self,request,required,optional=()):
        try:
            data=await request.json()
        except (ValueError,UnicodeError) as exc:
            raise ProjectError("Expected a JSON object.") from exc
        if not isinstance(data,dict) or not set(required)<=set(data) or set(data)-set(required)-set(optional):
            raise ProjectError("Invalid request fields.")
        return data

    async def call(self,fn,*args,status=200,**kwargs):
        result=await asyncio.to_thread(fn,*args,**kwargs)
        return web.json_response(result,status=status,headers={"Cache-Control":"no-store"})

    async def studio_list(self,r):
        archived=r.query.get("archived","false")
        if archived not in {"true","false"}:raise ProjectError("Invalid archived flag.")
        return await self.call(self.studio_workspaces.list,archived=="true")

    async def studio_create(self,r):
        d=await self.json(r,("name","snapshot"))
        return await self.call(self.studio_workspaces.create,d["name"],d["snapshot"],status=201)

    async def studio_get(self,r):
        return await self.call(self.studio_workspaces.get,r.match_info["pid"])

    async def studio_save(self,r):
        d=await self.json(r,("expected_revision","snapshot"))
        return await self.call(self.studio_workspaces.save,r.match_info["pid"],d["expected_revision"],d["snapshot"])

    async def studio_rename(self,r):
        d=await self.json(r,("expected_revision","name"))
        return await self.call(self.studio_workspaces.rename,r.match_info["pid"],d["expected_revision"],d["name"])

    async def studio_trash(self,r):
        d=await self.json(r,("expected_revision",))
        return await self.call(self.studio_workspaces.trash,r.match_info["pid"],d["expected_revision"],True)

    async def studio_restore(self,r):
        d=await self.json(r,("expected_revision",))
        return await self.call(self.studio_workspaces.trash,r.match_info["pid"],d["expected_revision"],False)

    async def list(self,r):
        archived=r.query.get("archived","false")
        if archived not in {"true","false"}: raise ProjectError("Invalid archived flag.")
        return await self.call(self.studio_workspaces.list_legacy,archived=="true")

    async def create(self,r):
        data=await self.json(r,("name",),("width","height","background"))
        data["title"]=data.pop("name")
        return await self.call(self.store.create,status=201,**data)

    async def get(self,r):
        return await self.call(self.store.get,r.match_info["pid"])

    async def save(self,r):
        data=await self.json(r,("expected_revision","document"))
        return await self.call(self.store.save,r.match_info["pid"],data["expected_revision"],data["document"])

    async def archive(self,r):
        data=await self.json(r,("expected_revision",))
        return await self.call(self.store.archive,r.match_info["pid"],data["expected_revision"],True)

    async def unarchive(self,r):
        data=await self.json(r,("expected_revision",))
        return await self.call(self.store.archive,r.match_info["pid"],data["expected_revision"],False)

    async def duplicate(self,r):
        data=await self.json(r,("expected_revision",),("name",))
        return await self.call(self.store.duplicate,r.match_info["pid"],data["expected_revision"],data.get("name"),status=201)

    async def revisions(self,r):
        return await self.call(self.store.revisions,r.match_info["pid"])

    async def restore(self,r):
        data=await self.json(r,("expected_revision","revision"))
        return await self.call(self.store.restore,r.match_info["pid"],data["expected_revision"],data["revision"])

    async def actions(self,r):
        data=await self.json(r,("expected_revision","actions"),("request_id",))
        return await self.call(self.store.apply,r.match_info["pid"],data["expected_revision"],data["actions"],data.get("request_id"))

    async def history_state(self,r):
        return await self.call(self.store.history_state,r.match_info["pid"])

    async def undo(self,r):
        data=await self.json(r,("expected_revision",))
        return await self.call(self.store.step_history,r.match_info["pid"],data["expected_revision"],"undo")

    async def redo(self,r):
        data=await self.json(r,("expected_revision",))
        return await self.call(self.store.step_history,r.match_info["pid"],data["expected_revision"],"redo")

    async def composite(self,r):
        from document_engine import composite
        from project_store import require_id
        pid=r.match_info["pid"]; raw=r.query.get("revision")
        if raw is not None and (not raw.isascii() or not raw.isdigit() or len(raw)>10):
            raise ProjectError("Invalid revision.")
        selected=None
        if "layers" in r.query: selected={require_id(x) for x in r.query["layers"].split(",")}
        def render():
            rev,doc,paths=self.store.snapshot(pid,int(raw) if raw is not None else None)
            if selected is not None and not selected<={l["id"] for l in doc["layers"]}:raise ProjectError("Layer not found.",404)
            image=composite(doc,paths,selected,transparent=selected is not None)
            buf=io.BytesIO();image.save(buf,"PNG");image.close()
            return rev,buf.getvalue()
        async with self.render_lock:
            rev,data=await asyncio.to_thread(render)
        return web.Response(body=data,content_type="image/png",headers={"Cache-Control":"no-store","X-Project-Revision":str(rev)})

    async def assets(self,r):
        return await self.call(self.store.assets,r.match_info["pid"])

    async def upload(self,r):
        try:
            reader=await r.multipart()
            field=await reader.next()
            if field is None or field.name!="file" or not field.filename:
                raise ProjectError("Choose an image in the file field.")
            data=bytearray()
            while chunk:=await field.read_chunk():
                data.extend(chunk)
                if len(data)>MAX_UPLOAD: raise ProjectError("Image upload exceeds 24 MB.",413)
        except (ValueError,AssertionError) as exc:
            raise ProjectError("Invalid multipart image upload.") from exc
        return await self.call(self.store.add_asset,r.match_info["pid"],bytes(data),field.filename,status=201)

    async def asset(self,r):
        path=await asyncio.to_thread(self.store.asset_path,r.match_info["pid"],r.match_info["aid"])
        return web.FileResponse(path,headers={"Cache-Control":"private, max-age=31536000, immutable","Content-Type":"image/png"})

@web.middleware
async def project_errors(request,handler):
    try:
        return await handler(request)
    except ProjectError as exc:
        return web.json_response({"error":str(exc)},status=exc.status,headers={"Cache-Control":"no-store"})