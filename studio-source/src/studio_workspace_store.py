"""Versioned Studio workspace snapshots, attached to the existing ProjectStore."""
import json
from studio_render_journal import project_has_active_renders
import re
from project_store import (ProjectError, name, now, identifier, require_id,
                           LEGACY_FORMAT, WORKSPACE_FORMAT, decode_project_object)

from workspace_media import input_path, prepare_workspace_media, retain_revision
from project_backup import _snapshot_ids
from media_catalog import MediaCatalog
from pixel_policy import MODERN


class StudioWorkspaceStore:
    def __init__(self, store, uploads):
        self.store=store
        self.uploads=uploads

    def validate(self, snapshot, resolver=None):
        if not isinstance(snapshot, dict) or set(snapshot)!={"workspace","edit","generate","mode"}:
            raise ProjectError("Invalid Studio workspace.")
        if snapshot["mode"] not in ("edit","generate"):
            raise ProjectError("Invalid Studio mode.")
        resolved={}
        def cached(path):
            if path not in resolved:resolved[path]=(resolver or (lambda n:input_path(self.uploads,n)))(path)
            return resolved[path]
        self.validate_collection(snapshot["workspace"],resolver=cached)
        for key in ("edit","generate"):
            if snapshot[key] is not None and not isinstance(snapshot[key],dict):raise ProjectError("Invalid draft.")
        try:encoded=json.dumps(snapshot,ensure_ascii=False,allow_nan=False)
        except (TypeError,ValueError):raise ProjectError("Invalid snapshot.")
        if len(encoded.encode("utf-8"))>8*1024*1024:raise ProjectError("Workspace snapshot exceeds 8 MiB.",413)
        return encoded

    def validate_collection(self, w, allow_history=True,resolver=None):
        resolver=resolver or (lambda n:input_path(self.uploads,n))
        if not isinstance(w,dict):raise ProjectError("Invalid layer collection.")
        if not isinstance(w,dict) or not {"layers","selected","counter"}<=set(w) or set(w)-{"layers","selected","counter","canvas","history"} or not isinstance(w["layers"],list):
            raise ProjectError("Invalid layer collection.")
        seen=set()
        for layer in w["layers"]:
            if not isinstance(layer,dict) or not {"id","name","path"}<=set(layer):
                raise ProjectError("Invalid layer.")
            lid=require_id(layer["id"])
            if lid in seen:raise ProjectError("Duplicate layer ID.")
            seen.add(lid)
            if not isinstance(layer["name"],str) or not layer["name"].strip() or len(layer["name"])>1024:
                raise ProjectError("Invalid layer name.")
            path=layer["path"]
            if path is not None and (not isinstance(path,str) or not re.fullmatch(r"[0-9a-f]{32}\.png",path) or not resolver(path).is_file()):
                raise ProjectError("A layer image is missing. Project was not saved.")
            self.validate_layer_metadata(layer,resolver=resolver)
            for key in ("undoRevisions","redoRevisions"):
                revisions=layer.get(key,[])
                if not isinstance(revisions,list):raise ProjectError("Invalid layer revision history.")
                for entry in revisions:
                    if not isinstance(entry,dict) or set(entry)!={"label","state"} or not isinstance(entry["label"],str) or not isinstance(entry["state"],dict) or "path" not in entry["state"]:
                        raise ProjectError("Invalid layer revision.")
                    self.validate_layer_metadata(entry["state"],resolver=resolver)
                    old=entry["state"]["path"]
                    if old is not None and (not isinstance(old,str) or not re.fullmatch(r"[0-9a-f]{32}\.png",old) or not resolver(old).is_file()):
                        raise ProjectError("A layer revision image is missing. Project was not saved.")
        if w["selected"] is not None and (not isinstance(w["selected"],str) or w["selected"] not in seen):raise ProjectError("Invalid selected layer.")
        if type(w["counter"]) is not int or w["counter"]<0:raise ProjectError("Invalid layer counter.")
        canvas=w.get("canvas")
        if canvas is not None:
            if not isinstance(canvas,dict) or set(canvas)-{"width","height","manual"} or type(canvas.get("manual",False)) is not bool:
                raise ProjectError("Invalid composition size.")
            try:MODERN.validate(canvas.get("width"),canvas.get("height"),"Workspace canvas")
            except ValueError as exc:raise ProjectError(str(exc)) from exc
        history=w.get("history")
        if history is not None:
            if not allow_history or not isinstance(history,dict) or set(history)!={"undo","redo"}:
                raise ProjectError("Invalid composition history.")
            for stack in history.values():
                if not isinstance(stack,list) or len(stack)>24:raise ProjectError("Invalid composition history.")
                for entry in stack:
                    if not isinstance(entry,dict) or set(entry)!={"label","state"} or not isinstance(entry["label"],str):raise ProjectError("Invalid composition revision.")
                    self.validate_collection(entry["state"],False,resolver=resolver)

    def validate_layer_metadata(self, layer,resolver=None):
        resolver=resolver or (lambda n:input_path(self.uploads,n))
        mask=layer.get("maskPath")
        if mask is not None and (not isinstance(mask,str) or not re.fullmatch(r"[0-9a-f]{32}\.png",mask) or not resolver(mask).is_file()):
            raise ProjectError("A layer mask is missing. Project was not saved.")
        for key in ("visible","referenceOnly","maskDisabled","maskInvert","locked"):
            if key in layer and type(layer[key]) is not bool:raise ProjectError("Invalid layer metadata.")
        if "opacity" in layer and (type(layer["opacity"]) not in (int,float) or not 0<=layer["opacity"]<=100):raise ProjectError("Invalid layer opacity.")
        if "blendMode" in layer and layer["blendMode"] not in ("source-over","multiply","screen","overlay","darken","lighten","color-dodge","color-burn","hard-light","soft-light","difference","exclusion","hue","saturation","color","luminosity"):
            raise ProjectError("Invalid layer blend mode.")
        p=layer.get("placement")
        if p is not None:
            if not isinstance(p,dict) or set(p)!={"x","y","w","h","angle"} or any(type(v) not in (int,float) or not -1000000<=v<=1000000 for v in p.values()) or p["w"]<=0 or p["h"]<=0:raise ProjectError("Invalid layer transform.")

    def list(self, archived=False):
        with self.store.connection() as c:
            # Unknown or missing metadata is never routed to the legacy API.
            return [dict(r) for r in c.execute("""SELECT p.*,f.kind AS project_format,
                f.version AS project_format_version,
                CASE WHEN f.kind='legacy' AND f.version=1 AND NOT EXISTS (SELECT 1 FROM studio_workspace_revisions w WHERE w.project_id=p.id) THEN 0 ELSE 1 END AS studio_workspace
                FROM projects p LEFT JOIN project_formats f ON p.id=f.project_id
                WHERE p.archived=? ORDER BY p.updated DESC,p.id""",(int(archived),))]

    def list_legacy(self, archived=False):
        return self.store.list(archived)

    def require_legacy(self, pid):
        with self.store.connection() as c:
            self.store.require_format(c, pid, LEGACY_FORMAT, active=False)

    def _current(self, c, pid, active=True,resolver=None):
        self.store.require_format(c, pid, WORKSPACE_FORMAT, active)
        p=self.store._get(c,pid,active)
        row=c.execute("SELECT snapshot FROM studio_workspace_revisions WHERE project_id=? AND revision=?",
                      (pid,p["revision"])).fetchone()
        if row is None:
            raise ProjectError("Workspace revision is missing. Restore a verified backup.",409)
        snapshot=decode_project_object(row[0],workspace=True)
        try:
            self.validate(snapshot,resolver=resolver)
        except (ProjectError,OSError,ValueError) as exc:
            raise ProjectError("Saved workspace cannot be read safely: " + str(exc),409) from exc
        return p,snapshot,row[0]

    def get(self,pid):
        with self.store.connection() as c:
            p,snapshot,_=self._current(c,pid)
            return {"id":pid,"name":p["name"],"revision":p["revision"],"snapshot":snapshot}

    def create(self,title,snapshot):
        title=name(title)
        encoded=self.validate(snapshot);names=list(_snapshot_ids(snapshot));cat=prepare_workspace_media(self.store,self.uploads,names)
        with self.store.connection(True) as c:
            pid=self.store._insert(c,{"name":title,"canvas":{"width":1024,"height":1024,"background":"#00000000"},"layers":[]},kind=WORKSPACE_FORMAT)
            c.execute("INSERT INTO studio_workspace_revisions VALUES(?,?,?)",(pid,1,encoded))
            retain_revision(c,cat,pid,1,names)
            return {"id":pid,"name":title,"revision":1}

    def save(self,pid,expected,snapshot):
        verified={}
        def resolver(n):
            if n not in verified:verified[n]=input_path(self.uploads,n)
            return verified[n]
        # Read and validate previous state outside the writer, then compare its
        # exact revision/serialized state under the writer before committing.
        with self.store.connection() as c:
            p,previous,previous_raw=self._current(c,pid,resolver=resolver);self.store._check(p,expected)
        encoded=self.validate(snapshot,resolver=resolver);names=list(_snapshot_ids(snapshot))
        try:cat=prepare_workspace_media(self.store,self.uploads,names,verified)
        except (OSError,ValueError) as exc:raise ProjectError("Media reference cannot be admitted: "+str(exc),409) from exc
        with self.store.connection(True) as c:
            self.store.require_format(c,pid,WORKSPACE_FORMAT);p=self.store._get(c,pid);self.store._check(p,expected)
            row=c.execute("SELECT snapshot FROM studio_workspace_revisions WHERE project_id=? AND revision=?",(pid,expected)).fetchone()
            if row is None or row[0]!=previous_raw:raise ProjectError("Project changed while verifying media.",409)
            if previous==snapshot:return {"id":pid,"name":p["name"],"revision":expected}
            new=self.store._save(c,p,p["document"])
            c.execute("INSERT INTO studio_workspace_revisions VALUES(?,?,?)",(pid,new["revision"],encoded))
            retain_revision(c,cat,pid,new["revision"],names)
            return {"id":pid,"name":p["name"],"revision":new["revision"]}

    def rename(self,pid,expected,title):
        title=name(title)
        with self.store.connection(True) as c:
            p,_,raw=self._current(c,pid);self.store._check(p,expected)
            if p["name"]==title:return {"id":pid,"name":title,"revision":expected}
            doc=p["document"];doc["name"]=title
            new=self.store._save(c,p,doc)
            c.execute("INSERT INTO studio_workspace_revisions VALUES(?,?,?)",(pid,new["revision"],raw))
            retain_revision(c,MediaCatalog(self.store),pid,new["revision"],list(_snapshot_ids(json.loads(raw))))
            return {"id":pid,"name":title,"revision":new["revision"]}

    def trash(self,pid,expected,archived=True):
        with self.store.connection(True) as c:
            p,_,raw=self._current(c,pid,False);self.store._check(p,expected)
            if p["archived"]==archived:return {"id":pid,"name":p["name"],"revision":expected,"archived":archived}
            if archived and project_has_active_renders(c, pid):
                raise ProjectError("Finish or cancel active AI jobs before deleting.",409)
            new=self.store._save(c,p,p["document"],record=False)
            c.execute("INSERT INTO studio_workspace_revisions VALUES(?,?,?)",(pid,new["revision"],raw))
            retain_revision(c,MediaCatalog(self.store),pid,new["revision"],list(_snapshot_ids(json.loads(raw))))
            c.execute("UPDATE projects SET archived=? WHERE id=?",(int(archived),pid))
            return {"id":pid,"name":p["name"],"revision":new["revision"],"archived":archived}
