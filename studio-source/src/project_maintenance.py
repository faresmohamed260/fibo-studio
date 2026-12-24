"""Offline, explicit project maintenance. No automatic deletion."""
import argparse, contextlib, hashlib, json, os, re
from pathlib import Path
from project_store import ProjectStore, ProjectError, require_id, verify_project_formats

@contextlib.contextmanager
def exclusive(root):
    root=Path(root)
    root.mkdir(parents=True,exist_ok=True)
    f=(root/".studio-maintenance.lock").open("a+b")
    locked=False
    try:
        if f.seek(0,2)==0:f.write(b"\0");f.flush()
        f.seek(0)
        try:
            if os.name=="nt":
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl
                fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
            locked=True
        except OSError as e:raise ProjectError("Project store is in use; stop Studio and other maintenance first.",409) from e
        yield
    finally:
        if locked:
            f.seek(0)
            if os.name=="nt":
                import msvcrt
                msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)
            else:
                import fcntl
                fcntl.flock(f,fcntl.LOCK_UN)
        f.close()

def tables(c):
    return {r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")}

def references(c,pid):
    # Retain all historical revisions, including discarded undo branches,
    # all job inputs and all candidates, even rejected/interrupted ones.
    keep=set()
    for row in c.execute("SELECT document FROM revisions WHERE project_id=?",(pid,)):
        for l in json.loads(row[0])["layers"]:
            keep.add(require_id(l["asset_id"],64))
            if l.get("mask_asset_id"):keep.add(require_id(l["mask_asset_id"],64))
    if "ai_jobs" in tables(c):
        for row in c.execute("SELECT request,candidates FROM ai_jobs WHERE project_id=?",(pid,)):
            req=json.loads(row[0])
            keep.update(require_id(a,64) for a in req.get("reference_ids",[]))
            if req.get("mask_asset_id"):keep.add(require_id(req["mask_asset_id"],64))
            for candidate in json.loads(row[1]):
                keep.add(require_id(candidate["asset_id"],64))
                if candidate.get("object_asset_id"):keep.add(require_id(candidate["object_asset_id"],64))
    return keep

def _plan(c,store,pid=None,purge=False):
    verify_project_formats(c)
    if purge and pid is None:raise ProjectError("Purge requires one archived project.")
    if "ai_jobs" in tables(c) and c.execute("SELECT 1 FROM ai_jobs WHERE state IN ('queued','running','cancelling') LIMIT 1").fetchone():
        raise ProjectError("Resolve active jobs before maintenance.",409)
    projects=[dict(p) for p in c.execute("SELECT id,name,revision,archived FROM projects ORDER BY id")]
    memberships={p["id"]:{r[0] for r in c.execute("SELECT asset_id FROM project_assets WHERE project_id=?",(p["id"],))} for p in projects}
    remove=[]
    chosen=[p for p in projects if pid is None or p["id"]==pid]
    if pid is not None and not chosen:raise ProjectError("Project not found.",404)
    for p in projects:
        keep=references(c,p["id"])
        if not keep<=memberships[p["id"]]:raise ProjectError("Broken project references; aborting cleanup.",500)
        if p not in chosen:continue
        if purge:
            if not p["archived"]:raise ProjectError("Archive the project before permanent purge.",409)
            candidates=memberships[p["id"]]
        else:candidates=memberships[p["id"]]-keep
        remove.extend([p["id"],a] for a in sorted(candidates))
    pairs={tuple(x) for x in remove}
    remaining={a for p,ids in memberships.items() for a in ids if (p,a) not in pairs}
    rows={r["id"]:r["bytes"] for r in c.execute("SELECT id,bytes FROM assets")}
    if not remaining<=set(rows):raise ProjectError("Missing asset metadata.",500)
    # Check all registered files before destructive work.
    for a,n in rows.items():
        require_id(a,64);path=store.blobs/(a+".png")
        if not path.is_file() or path.stat().st_size!=n:raise ProjectError("Missing or truncated asset; aborting cleanup.",500)
    dead=sorted(set(rows)-remaining)
    orphans=sorted(p.stem for p in store.blobs.glob("*.png") if re.fullmatch(r"[0-9a-f]{64}",p.stem) and p.stem not in rows)
    result={"project_id":pid,"purge":purge,"projects":chosen,"memberships":remove,"blobs":dead,"orphans":orphans,"bytes":sum(rows[a] for a in dead)+sum((store.blobs/(a+".png")).stat().st_size for a in orphans)}
    result["token"]=hashlib.sha256(json.dumps(result,sort_keys=True).encode()).hexdigest()
    return result

def maintain(root,pid=None,purge=False,apply_token=None):
    root=Path(root).resolve()
    if not (root/"projects.sqlite3").is_file():raise ProjectError("Project database does not exist.")
    if pid is not None:require_id(pid)
    with exclusive(root):
        store=ProjectStore(root)
        with store.connection(True) as c:
            plan=_plan(c,store,pid,purge)
            if apply_token is None:return plan
            if apply_token!=plan["token"]:raise ProjectError("Cleanup plan changed; review a fresh dry run.",409)
            if purge:
                t=tables(c)
                for table in ("ai_acceptances","ai_rejections"):
                    if table in t:c.execute(f"DELETE FROM {table} WHERE job_id IN (SELECT id FROM ai_jobs WHERE project_id=?)",(pid,))
                for table in ("ai_jobs","document_requests","document_history","studio_workspace_revisions","revisions","project_assets"):
                    if table in t:c.execute(f"DELETE FROM {table} WHERE project_id=?",(pid,))
                c.execute("DELETE FROM projects WHERE id=?",(pid,))
            else:c.executemany("DELETE FROM project_assets WHERE project_id=? AND asset_id=?",plan["memberships"])
            c.executemany("DELETE FROM assets WHERE id=?",[(a,) for a in plan["blobs"]])
            if c.execute("PRAGMA foreign_key_check").fetchone():raise ProjectError("Foreign key check failed.",500)
        # Metadata first, then unlink. If interrupted here, next dry run sees orphans.
        # Exclusive lock excludes Studio and other supported maintenance processes.
        failures=[]
        for a in plan["blobs"]+plan["orphans"]:
            try:(store.blobs/(a+".png")).unlink(missing_ok=True)
            except OSError:failures.append(a)
        return {**plan,"applied":True,"unlink_failures":failures}

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("root",type=Path);p.add_argument("--project");p.add_argument("--purge-archived",action="store_true");p.add_argument("--apply-token")
    a=p.parse_args()
    try:print(json.dumps(maintain(a.root,a.project,a.purge_archived,a.apply_token),indent=2))
    except ProjectError as e:p.exit(1,str(e)+"\n")