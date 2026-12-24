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


# Document format identity is independent of SQLite's database-wide schema version.
FORMAT_VERSION = 1
LEGACY_FORMAT = "legacy"
WORKSPACE_FORMAT = "workspace"


def _table_exists(c, name):
    return c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone() is not None


def decode_project_object(raw, *, workspace=False):
    try:
        result = json.loads(raw)
        if not isinstance(result, dict):
            raise ValueError("Expected object")
        if workspace:
            if (set(result) != {"workspace", "edit", "generate", "mode"}
                    or not isinstance(result["workspace"], dict)
                    or not isinstance(result["workspace"].get("layers"), list)
                    or result["mode"] not in ("edit", "generate")
                    or any(result[k] is not None and not isinstance(result[k], dict)
                           for k in ("edit", "generate"))):
                raise ValueError("Invalid workspace structure")
        elif (set(result) != {"name", "canvas", "layers"}
              or not isinstance(result["name"], str)
              or not isinstance(result["canvas"], dict)
              or not isinstance(result["layers"], list)):
            raise ValueError("Invalid document structure")
        return result
    except (ValueError, TypeError, KeyError, RecursionError) as exc:
        raise ProjectError("Project content is damaged. Restore a verified backup before changing it.", 409) from exc


def _format_identity(c, pid):
    row = c.execute("SELECT kind,version FROM project_formats WHERE project_id=?", (pid,)).fetchone()
    if row is None:
        raise ProjectError("Project format is missing. Restore a verified backup before changing it.", 409)
    kind, version = row
    if kind not in (LEGACY_FORMAT, WORKSPACE_FORMAT) or type(version) is not int or version != FORMAT_VERSION:
        raise ProjectError("Unsupported project format or version. Use a compatible Studio release.", 409)
    return kind, version


def _check_format_evidence(c, pid, kind, *, deep=False):
    """Check paired revisions; only the format identity decides the content owner."""
    current = c.execute("SELECT revision,name FROM projects WHERE id=?", (pid,)).fetchone()
    if current is None:
        raise ProjectError("Project not found.", 404)
    doc = c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?", (pid, current[0])).fetchone()
    if doc is None:
        raise ProjectError("Project revision is missing. Restore a verified backup.", 409)
    content = decode_project_object(doc[0])
    if content.get("name") != current[1]:
        raise ProjectError("Project metadata and revision disagree. Restore a verified backup.", 409)
    has_table = _table_exists(c, "studio_workspace_revisions")
    if kind == LEGACY_FORMAT:
        if has_table and c.execute("SELECT 1 FROM studio_workspace_revisions WHERE project_id=? LIMIT 1", (pid,)).fetchone():
            raise ProjectError("Project format disagrees with saved workspace content. Restore a verified backup.", 409)
        if deep:
            for row in c.execute("SELECT document FROM revisions WHERE project_id=?", (pid,)):
                decode_project_object(row[0])
        return
    if not has_table or not c.execute("SELECT 1 FROM studio_workspace_revisions WHERE project_id=? AND revision=?", (pid, current[0])).fetchone():
        raise ProjectError("Workspace revision is missing. Restore a verified backup.", 409)
    if content.get("layers") != []:
        raise ProjectError("Project contains competing legacy and workspace documents. Restore a verified backup.", 409)
    if c.execute("""SELECT 1 FROM revisions r WHERE r.project_id=? AND NOT EXISTS
        (SELECT 1 FROM studio_workspace_revisions s WHERE s.project_id=r.project_id AND s.revision=r.revision) LIMIT 1""", (pid,)).fetchone():
        raise ProjectError("Workspace revision history is incomplete. Restore a verified backup.", 409)
    if deep:
        for doc, snapshot in c.execute("""SELECT r.document,s.snapshot FROM revisions r
            JOIN studio_workspace_revisions s USING(project_id,revision) WHERE r.project_id=?""", (pid,)):
            if decode_project_object(doc).get("layers") != []:
                raise ProjectError("Mixed legacy/workspace document history. Restore a verified backup.", 409)
            decode_project_object(snapshot, workspace=True)


def verify_project_formats(c):
    """Read-only verification for backup and maintenance; supports pre-D-02 stores."""
    explicit = _table_exists(c, "project_formats")
    ws_table = _table_exists(c, "studio_workspace_revisions")
    for (pid,) in c.execute("SELECT id FROM projects").fetchall():
        if explicit:
            kind, _ = _format_identity(c, pid)
        else:
            # One-time adoption of the old documented discriminator. Never use it
            # to repair or reinterpret an already versioned record.
            kind = WORKSPACE_FORMAT if ws_table and c.execute(
                "SELECT 1 FROM studio_workspace_revisions WHERE project_id=? LIMIT 1", (pid,)).fetchone() else LEGACY_FORMAT
        _check_format_evidence(c, pid, kind, deep=True)


def _install_project_formats(c):
    """Atomic, additive migration. Existing project/revision layouts stay intact."""
    new = not _table_exists(c, "project_formats")
    if new:
        verify_project_formats(c)
    c.execute("""CREATE TABLE IF NOT EXISTS studio_workspace_revisions(
        project_id TEXT NOT NULL, revision INTEGER NOT NULL, snapshot TEXT NOT NULL,
        PRIMARY KEY(project_id,revision),
        FOREIGN KEY(project_id,revision) REFERENCES revisions(project_id,revision))""")
    if new:
        c.execute("""CREATE TABLE project_formats(
            project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
            kind TEXT NOT NULL, version INTEGER NOT NULL CHECK(version > 0))""")
        c.execute("""INSERT INTO project_formats(project_id,kind,version)
            SELECT p.id,CASE WHEN EXISTS(SELECT 1 FROM studio_workspace_revisions s
            WHERE s.project_id=p.id) THEN 'workspace' ELSE 'legacy' END,1 FROM projects p""")
    # Previous version's normal create flow inserts project, revision 1 and,
    # for Studio, the first snapshot in the same transaction. These two
    # compatibility triggers keep identities correct if that source is rolled
    # back and users make new saves before applying the update again.
    c.execute("""CREATE TRIGGER IF NOT EXISTS project_format_create
        AFTER INSERT ON projects BEGIN
          INSERT INTO project_formats(project_id,kind,version) VALUES(NEW.id,'legacy',1);
        END""")
    c.execute("""CREATE TRIGGER IF NOT EXISTS project_format_first_workspace
        AFTER INSERT ON studio_workspace_revisions WHEN NEW.revision=1
          AND (SELECT revision FROM projects WHERE id=NEW.project_id)=1
          AND NOT EXISTS(SELECT 1 FROM project_assets WHERE project_id=NEW.project_id)
          AND NOT EXISTS(SELECT 1 FROM document_history WHERE project_id=NEW.project_id)
        BEGIN
          UPDATE project_formats SET kind='workspace'
          WHERE project_id=NEW.project_id AND kind='legacy' AND version=1;
        END""")
    if new:
        verify_project_formats(c)



class ProjectStore:
    def __init__(self, root):
        self.root=Path(root)
        self.blobs=self.root/"assets"
        self.blobs.mkdir(parents=True,exist_ok=True)
        self.db=self.root/"projects.sqlite3"
        with self.connection(True) as c:
            version=c.execute("PRAGMA user_version").fetchone()[0]
            if version != 3 and (version != 0 or _table_exists(c,"projects")):
                raise ProjectError("Unsupported project database schema. Use a compatible Studio release.",409)
            schema = """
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
            """
            for statement in schema.split(";"):
                if statement.strip(): c.execute(statement)
            _install_project_formats(c)
            if c.execute("PRAGMA user_version").fetchone()[0] == 0:
                c.execute("PRAGMA user_version=3")
        with self.connection(transaction=False) as c:
            c.execute("PRAGMA journal_mode=WAL")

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

    def require_format(self,c,pid,kind,active=True):
        p=self._row(c,pid,active)
        actual,_=_format_identity(c,pid)
        if actual != kind:
            raise ProjectError("This project uses a different document format.",409)
        _check_format_evidence(c,pid,actual)
        return p

    def _get(self,c,pid,active=True):
        p=self._row(c,pid,active)
        row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,p["revision"])).fetchone()
        if row is None: raise ProjectError("Project revision is missing. Restore a verified backup.",409)
        return {**dict(p),"archived":bool(p["archived"]),"document":decode_project_object(row["document"])}

    def _insert(self,c,doc,*,kind=LEGACY_FORMAT):
        pid=identifier(); t=now()
        c.execute("INSERT INTO projects VALUES(?,?,?,?,?,0)",(pid,doc["name"],1,t,t))
        if kind != LEGACY_FORMAT:
            if kind != WORKSPACE_FORMAT: raise ProjectError("Unsupported project format.",409)
            c.execute("UPDATE project_formats SET kind=? WHERE project_id=?",(kind,pid))
        c.execute("INSERT INTO revisions VALUES(?,?,?,?)",(pid,1,json.dumps(doc,ensure_ascii=False),t))
        return pid

    def create(self,title,width=1024,height=1024,background="#00000000"):
        doc=validate_document({"name":title,"canvas":{"width":width,"height":height,"background":background},"layers":[]},set())
        with self.connection(True) as c:
            pid=self._insert(c,doc)
            return self._get(c,pid)

    def list(self,archived=False):
        with self.connection() as c:
            return [dict(p) for p in c.execute("SELECT p.* FROM projects p JOIN project_formats f ON p.id=f.project_id WHERE archived=? AND f.kind=? AND f.version=? AND NOT EXISTS (SELECT 1 FROM studio_workspace_revisions w WHERE w.project_id=p.id) ORDER BY updated DESC,id",(int(archived),LEGACY_FORMAT,FORMAT_VERSION))]

    def get(self,pid):
        with self.connection() as c:
            self.require_format(c,pid,LEGACY_FORMAT)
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
            p=self.require_format(c,pid,LEGACY_FORMAT);self._check(p,expected)
            assets={r[0] for r in c.execute("SELECT asset_id FROM project_assets WHERE project_id=?",(pid,))}
            doc=validate_document(doc,assets)
            old=self._get(c,pid)
            if old["document"]==doc: return old
            return self._save(c,p,doc)

    def archive(self,pid,expected,archived=True):
        with self.connection(True) as c:
            p=self.require_format(c,pid,LEGACY_FORMAT,False);self._check(p,expected)
            if bool(p["archived"])==archived: return self._get(c,pid,False)
            if archived and project_has_active_renders(c, pid):
                raise ProjectError("Finish or cancel active AI jobs before archiving.",409)
            old=self._get(c,pid,False)
            self._save(c,p,old["document"],record=False)
            c.execute("UPDATE projects SET archived=? WHERE id=?",(int(archived),pid))
            return self._get(c,pid,False)

    def duplicate(self,pid,expected,title=None):
        with self.connection(True) as c:
            p=self.require_format(c,pid,LEGACY_FORMAT);self._check(p,expected)
            doc=self._get(c,pid)["document"]
            doc["name"]=name(title if title is not None else (doc["name"][:155]+" copy"))
            new=self._insert(c,doc)
            c.execute("INSERT INTO project_assets SELECT ?,asset_id,name,created FROM project_assets WHERE project_id=?",(new,pid))
            return self._get(c,new)

    def revisions(self,pid):
        with self.connection() as c:
            self.require_format(c,pid,LEGACY_FORMAT)
            return [dict(r) for r in c.execute("SELECT revision,created FROM revisions WHERE project_id=? ORDER BY revision DESC",(pid,))]

    def restore(self,pid,expected,revision):
        integer(revision,1,2**31-1)
        with self.connection(True) as c:
            p=self.require_format(c,pid,LEGACY_FORMAT);self._check(p,expected)
            row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,revision)).fetchone()
            if not row: raise ProjectError("Revision not found.",404)
            return self._save(c,p,decode_project_object(row["document"]))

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
            self.require_format(c,pid,LEGACY_FORMAT)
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
            self.require_format(c,pid,LEGACY_FORMAT)
            return [dict(a) for a in c.execute("SELECT a.*,pa.name FROM assets a JOIN project_assets pa ON a.id=pa.asset_id WHERE pa.project_id=? ORDER BY pa.created DESC",(pid,))]

    def asset_path(self,pid,aid):
        with self.connection() as c:
            self.require_format(c,pid,LEGACY_FORMAT);self._asset(c,pid,aid)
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
            self.require_format(c,pid,LEGACY_FORMAT)
            past,future=self._history(c,pid)
            return {"can_undo":bool(past),"can_redo":bool(future)}

    def step_history(self,pid,expected,direction):
        if direction not in ("undo","redo"): raise ProjectError("Invalid history direction.")
        with self.connection(True) as c:
            p=self.require_format(c,pid,LEGACY_FORMAT);self._check(p,expected)
            past,future=self._history(c,pid)
            source,target=(past,future) if direction=="undo" else (future,past)
            if not source: raise ProjectError("No revision to "+direction+".",409)
            rev=source.pop();target.append(p["revision"])
            row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,rev)).fetchone()
            self._set_history(c,pid,past,future)
            return self._save(c,p,decode_project_object(row["document"]),record=False)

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
            p=self.require_format(c,pid,LEGACY_FORMAT)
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
            p=self.require_format(c,pid,LEGACY_FORMAT)
            rev=p["revision"] if revision is None else integer(revision,1,2**31-1)
            row=c.execute("SELECT document FROM revisions WHERE project_id=? AND revision=?",(pid,rev)).fetchone()
            if not row: raise ProjectError("Revision not found.",404)
            assets={r[0] for r in c.execute("SELECT asset_id FROM project_assets WHERE project_id=?",(pid,))}
            doc=validate_document(decode_project_object(row["document"]),assets)
            return rev,doc,{a:self.blobs/(a+".png") for a in assets}