"""Durable project metadata and immutable RGBA assets for FIBO Studio."""
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import io
import json
from studio_render_journal import project_has_active_renders
import math
import os
import re
import sqlite3
import uuid
from PIL import Image, ImageOps

from project_domain import (MAX_PIXELS, MAX_UPLOAD, MAX_LAYERS, ProjectError, now,
                            identifier, require_id, name, integer, number, color,
                            boolean, validate_document)


class ProjectStore:
    def __init__(self, root):
        self.root=Path(root)
        self.blobs=self.root/"assets"
        self.blobs.mkdir(parents=True,exist_ok=True)
        self.db=self.root/"projects.sqlite3"
        with self.connection(transaction=False) as c:
            c.execute("PRAGMA journal_mode=WAL")
            c.executescript("""
            CREATE TABLE IF NOT EXISTS projects(
              id TEXT PRIMARY KEY, name TEXT NOT NULL, revision INTEGER NOT NULL,
              created TEXT NOT NULL, updated TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS revisions(
              project_id TEXT NOT NULL REFERENCES projects(id), revision INTEGER NOT NULL,
              document TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY(project_id,revision));
            CREATE TABLE IF NOT EXISTS assets(
              id TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL,
              bytes INTEGER NOT NULL, created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS project_assets(
              project_id TEXT NOT NULL REFERENCES projects(id), asset_id TEXT NOT NULL REFERENCES assets(id),
              name TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY(project_id,asset_id));
            CREATE TABLE IF NOT EXISTS document_history(
              project_id TEXT PRIMARY KEY REFERENCES projects(id),
              past TEXT NOT NULL DEFAULT '[]', future TEXT NOT NULL DEFAULT '[]');
            CREATE TABLE IF NOT EXISTS document_requests(
              project_id TEXT NOT NULL REFERENCES projects(id), request_id TEXT NOT NULL,
              payload_hash TEXT NOT NULL, result_revision INTEGER NOT NULL,
              PRIMARY KEY(project_id,request_id));
            PRAGMA user_version=3;
            """)

    @contextmanager
    def connection(self, write=False, transaction=True):
        c=sqlite3.connect(self.db,timeout=15,isolation_level=None)
        c.row_factory=sqlite3.Row
        c.execute("PRAGMA foreign_keys=ON")
        c.execute("PRAGMA synchronous=FULL")
        try:
            if transaction: c.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield c
            c.commit()
        except BaseException:
            c.rollback()
            raise
        finally: c.close()

    def _row(self,c,pid,active=True):
        require_id(pid)
        p=c.execute("SELECT * FROM projects WHERE id=?",(pid,)).fetchone()
        if p is None or (active and p["archived"]): raise ProjectError("Project not found.",404)
        return p

    def _get(self,c,pid,active=True):
        p=self._row(c,pid,active)
        row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,p["revision"])).fetchone()
        return {**dict(p),"archived":bool(p["archived"]),"document":json.loads(row["document"])}

    def _insert(self,c,doc):
        pid=identifier(); t=now()
        c.execute("INSERT INTO projects VALUES(?,?,?,?,?,0)",(pid,doc["name"],1,t,t))
        c.execute("INSERT INTO revisions VALUES(?,?,?,?)",(pid,1,json.dumps(doc,ensure_ascii=False),t))
        return pid

    def create(self,title,width=1024,height=1024,background="#00000000"):
        doc=validate_document({"name":title,"canvas":{"width":width,"height":height,"background":background},"layers":[]},set())
        with self.connection(True) as c:
            pid=self._insert(c,doc)
            return self._get(c,pid)

    def list(self,archived=False):
        with self.connection() as c:
            return [dict(p) for p in c.execute("SELECT * FROM projects WHERE archived=? ORDER BY updated DESC,id",(int(archived),))]

    def get(self,pid):
        with self.connection() as c:
            return self._get(c,pid)

    def _check(self,p,expected):
        if type(expected) is not int or expected != p["revision"]:
            raise ProjectError("Revision conflict; reload project before saving.",409)

    def _save(self,c,p,doc,record=True):
        pid=p["id"]; rev=p["revision"]+1; t=now()
        if record:
            past,future=self._history(c,pid)
            self._set_history(c,pid,past+[p["revision"]],[])
        c.execute("INSERT INTO revisions VALUES(?,?,?,?)",(pid,rev,json.dumps(doc,ensure_ascii=False),t))
        c.execute("UPDATE projects SET name=?,revision=?,updated=? WHERE id=?",(doc["name"],rev,t,pid))
        return self._get(c,pid,False)

    def save(self,pid,expected,doc):
        with self.connection(True) as c:
            p=self._row(c,pid);self._check(p,expected)
            assets={r[0] for r in c.execute("SELECT asset_id FROM project_assets WHERE project_id=?",(pid,))}
            doc=validate_document(doc,assets)
            old=self._get(c,pid)
            if old["document"]==doc: return old
            return self._save(c,p,doc)

    def archive(self,pid,expected,archived=True):
        with self.connection(True) as c:
            p=self._row(c,pid,False);self._check(p,expected)
            if bool(p["archived"])==archived: return self._get(c,pid,False)
            if archived and project_has_active_renders(c, pid):
                raise ProjectError("Finish or cancel active AI jobs before archiving.",409)
            old=self._get(c,pid,False)
            self._save(c,p,old["document"],record=False)
            c.execute("UPDATE projects SET archived=? WHERE id=?",(int(archived),pid))
            return self._get(c,pid,False)

    def duplicate(self,pid,expected,title=None):
        with self.connection(True) as c:
            p=self._row(c,pid);self._check(p,expected)
            doc=self._get(c,pid)["document"]
            doc["name"]=name(title if title is not None else (doc["name"][:155]+" copy"))
            new=self._insert(c,doc)
            c.execute("INSERT INTO project_assets SELECT ?,asset_id,name,created FROM project_assets WHERE project_id=?",(new,pid))
            return self._get(c,new)

    def revisions(self,pid):
        with self.connection() as c:
            self._row(c,pid)
            return [dict(r) for r in c.execute("SELECT revision,created FROM revisions WHERE project_id=? ORDER BY revision DESC",(pid,))]

    def restore(self,pid,expected,revision):
        integer(revision,1,2**31-1)
        with self.connection(True) as c:
            p=self._row(c,pid);self._check(p,expected)
            row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,revision)).fetchone()
            if not row: raise ProjectError("Revision not found.",404)
            return self._save(c,p,json.loads(row["document"]))

    def add_asset(self,pid,data,filename,*,internal=False):
        filename=name(filename)
        if not isinstance(data,bytes) or not 0<len(data)<=(160*1024*1024 if internal else MAX_UPLOAD):
            raise ProjectError("Image upload must be 1 byte to 24 MB.")
        try:
            with Image.open(io.BytesIO(data)) as im:
                if im.width*im.height>MAX_PIXELS or max(im.size)>16384:
                    raise ProjectError("Asset exceeds image dimensions limit.")
                if getattr(im,"n_frames",1)!=1:
                    raise ProjectError("Animated images are not supported.")
                rgba=ImageOps.exif_transpose(im).convert("RGBA")
                w,h=rgba.size; buf=io.BytesIO();rgba.save(buf,"PNG")
        except (OSError,ValueError,Image.DecompressionBombError) as exc:
            raise ProjectError("Unsupported or corrupt image.") from exc
        content=buf.getvalue();aid=hashlib.sha256(content).hexdigest()
        path=self.blobs/(aid+".png");t=now()
        with self.connection(True) as c:
            self._row(c,pid)
            if not path.exists():
                tmp=self.blobs/(identifier()+".tmp")
                try:
                    with tmp.open("xb") as stream:
                        stream.write(content);stream.flush();os.fsync(stream.fileno())
                    os.replace(tmp,path)
                finally: tmp.unlink(missing_ok=True)
            c.execute("INSERT OR IGNORE INTO assets VALUES(?,?,?,?,?)",(aid,w,h,len(content),t))
            c.execute("INSERT OR IGNORE INTO project_assets VALUES(?,?,?,?)",(pid,aid,filename,t))
            return self._asset(c,pid,aid)

    def _asset(self,c,pid,aid):
        require_id(aid,64)
        a=c.execute("SELECT a.*,pa.name FROM assets a JOIN project_assets pa ON a.id=pa.asset_id WHERE pa.project_id=? AND a.id=?",(pid,aid)).fetchone()
        if a is None: raise ProjectError("Asset not found.",404)
        return dict(a)

    def assets(self,pid):
        with self.connection() as c:
            self._row(c,pid)
            return [dict(a) for a in c.execute("SELECT a.*,pa.name FROM assets a JOIN project_assets pa ON a.id=pa.asset_id WHERE pa.project_id=? ORDER BY pa.created DESC",(pid,))]

    def asset_path(self,pid,aid):
        with self.connection() as c:
            self._row(c,pid);self._asset(c,pid,aid)
            path=self.blobs/(aid+".png")
            if not path.is_file(): raise ProjectError("Asset file missing.",500)
            return path

    def _history(self,c,pid):
        row=c.execute("SELECT past,future FROM document_history WHERE project_id=?",(pid,)).fetchone()
        return (json.loads(row["past"]),json.loads(row["future"])) if row else ([],[])

    def _set_history(self,c,pid,past,future):
        c.execute("INSERT INTO document_history VALUES(?,?,?) ON CONFLICT(project_id) DO UPDATE SET past=excluded.past,future=excluded.future",(pid,json.dumps(past[-200:]),json.dumps(future[-200:])))

    def history_state(self,pid):
        with self.connection() as c:
            self._row(c,pid)
            past,future=self._history(c,pid)
            return {"can_undo":bool(past),"can_redo":bool(future)}

    def step_history(self,pid,expected,direction):
        if direction not in ("undo","redo"): raise ProjectError("Invalid history direction.")
        with self.connection(True) as c:
            p=self._row(c,pid);self._check(p,expected)
            past,future=self._history(c,pid)
            source,target=(past,future) if direction=="undo" else (future,past)
            if not source: raise ProjectError("No revision to "+direction+".",409)
            rev=source.pop();target.append(p["revision"])
            row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,rev)).fetchone()
            self._set_history(c,pid,past,future)
            return self._save(c,p,json.loads(row["document"]),record=False)

    def apply(self,pid,expected,actions,request_id=None):
        from document_engine import apply_actions
        fingerprint=None
        if request_id is not None:
            require_id(request_id)
            try:
                payload=json.dumps([expected,actions],sort_keys=True,separators=(",",":"),allow_nan=False)
                fingerprint=hashlib.sha256(payload.encode()).hexdigest()
            except (TypeError,ValueError) as exc: raise ProjectError("Invalid action payload.") from exc
        with self.connection(True) as c:
            p=self._row(c,pid)
            if request_id is not None:
                prior=c.execute("SELECT * FROM document_requests WHERE project_id=? AND request_id=?",(pid,request_id)).fetchone()
                if prior:
                    if prior["payload_hash"]!=fingerprint:raise ProjectError("Request ID reused with different content.",409)
                    if prior["result_revision"]!=p["revision"]:raise ProjectError("Edit already committed; a newer revision exists. Reload project.",409)
                    return self._get(c,pid)
            self._check(p,expected)
            old=self._get(c,pid)["document"]
            assets={r["id"]:dict(r) for r in c.execute("SELECT a.* FROM assets a JOIN project_assets pa ON a.id=pa.asset_id WHERE pa.project_id=?",(pid,))}
            doc=validate_document(apply_actions(old,actions,assets),set(assets))
            result=self._get(c,pid) if doc==old else self._save(c,p,doc)
            if request_id is not None:
                c.execute("INSERT INTO document_requests VALUES(?,?,?,?)",(pid,request_id,fingerprint,result["revision"]))
            return result

    def snapshot(self,pid,revision=None):
        with self.connection() as c:
            p=self._row(c,pid)
            rev=p["revision"] if revision is None else integer(revision,1,2**31-1)
            row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,rev)).fetchone()
            if not row: raise ProjectError("Revision not found.",404)
            assets={r[0] for r in c.execute("SELECT asset_id FROM project_assets WHERE project_id=?",(pid,))}
            doc=validate_document(json.loads(row["document"]),assets)
            return rev,doc,{a:self.blobs/(a+".png") for a in assets}