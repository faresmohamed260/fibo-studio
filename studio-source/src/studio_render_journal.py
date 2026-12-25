"""Durable status for Studio renders. Interrupted requests are never replayed."""
import json
import re
import time
from project_domain import ProjectError, require_id
from gemini_transport import gemini_failure_code, GEMINI_FAILURE_MESSAGES

_RETENTION_SECONDS = 7 * 24 * 60 * 60
_HISTORY_URL = re.compile(r"/local/history/[0-9a-f]{32}/image/[0-9]+")
_ACTIVE = ("pending", "running", "cancelling")
_TERMINAL = ("completed", "failed", "cancelled", "interrupted")

# Persist only allowlisted categories, never raw dependency messages or prompts.
FAILURE_MESSAGES = {
    **GEMINI_FAILURE_MESSAGES,
    "worker_unavailable": "AI worker is unavailable. Restart Studio and try again.",
    "timeout": "The AI job timed out. Check worker status before retrying.",
    "memory": "The AI worker ran out of memory. Try a smaller image or close other GPU apps.",
    "output": "The AI worker did not produce a valid result. Try again.",
    "dependency": "An AI dependency is missing or incomplete. Repair the installation and try again.",
    "job_failed": "The AI job failed. Check Studio logs and try again.",
}

def failure_code(message):
    code = gemini_failure_code(message)
    if code: return code
    value = str(message or "").lower()
    if "out of memory" in value or "not enough memory" in value:
        return "memory"
    if "timed out" in value or "timeout" in value:
        return "timeout"
    if "valid image" in value or "valid result" in value or "output" in value:
        return "output"
    if "missing" in value or "incomplete" in value or "not installed" in value:
        return "dependency"
    if any(word in value for word in ("worker", "comfyui", "backend", "permission", "launch")):
        return "worker_unavailable"
    return "job_failed"


def partial_errors(errors):
    """Keep only bounded source indexes and allowlisted failure categories."""
    result = []
    seen = set()
    for item in errors if isinstance(errors, list) else []:
        if not isinstance(item, dict):
            continue
        index = item.get("index")
        if type(index) is not int or not 0 <= index < 32 or index in seen:
            continue
        seen.add(index)
        result.append({"index": index, "code": failure_code(item.get("error"))})
    return result


def display_partial_errors(errors):
    return [{"index": item["index"], "error": FAILURE_MESSAGES.get(item["code"], FAILURE_MESSAGES["job_failed"])}
            for item in errors]


def _references(images):
    """Keep only saved-media pointers and display metadata, never request data."""
    result = []
    for image in images:
        url = image.get("image_data", "")
        if not isinstance(url, str) or not _HISTORY_URL.fullmatch(url):
            continue
        item = {"image_data": url, "history_id": url.split("/")[3]}
        filename = image.get("filename")
        if isinstance(filename, str) and re.fullmatch(r"[a-zA-Z0-9_.-]+", filename):
            item["filename"] = filename
        for key in ("seconds", "seed", "width", "height", "source_index", "transparent"):
            value = image.get(key)
            if type(value) in (int, float, bool):
                item[key] = value
        result.append(item)
    return json.dumps(result, separators=(",", ":"))


def project_has_active_renders(connection, project_id):
    """Check the authoritative journal inside the caller's project transaction."""
    columns = {row[1] for row in connection.execute("PRAGMA table_info(studio_render_journal)")}
    if "project_id" in columns and connection.execute(
        "SELECT 1 FROM studio_render_journal WHERE project_id=? "
        "AND state IN ('pending','running','cancelling') LIMIT 1", (project_id,)
    ).fetchone() is not None:
        return True
    # Old installed databases can contain pre-Studio work. Preserve their guard
    # through this same query; new submissions write only the Studio journal.
    if connection.execute("SELECT 1 FROM sqlite_master WHERE name='ai_jobs' AND type='table'").fetchone():
        return connection.execute(
            "SELECT 1 FROM ai_jobs WHERE project_id=? AND state IN ('queued','running','cancelling') LIMIT 1",
            (project_id,),
        ).fetchone() is not None
    return False


class RenderJournal:
    def __init__(self, store):
        self.store = store

    def recover(self):
        with self.store.connection(write=True) as db:
            db.execute("""
                UPDATE studio_render_journal SET state=CASE WHEN state='cancelling'
                    THEN 'cancelled' ELSE 'interrupted' END, updated_at=?
                WHERE state IN ('pending','running','cancelling')
            """, (time.time(),))
            self._expire(db)

    def _expire(self, db):
        db.execute("""DELETE FROM media_references WHERE owner_kind='job' AND owner_id IN
            (SELECT id FROM studio_render_journal WHERE updated_at<? AND state IN ('completed','failed','cancelled','interrupted'))""",(time.time()-_RETENTION_SECONDS,))
        db.execute("""
            DELETE FROM studio_render_journal WHERE updated_at<?
            AND state IN ('completed','failed','cancelled','interrupted')
        """, (time.time() - _RETENTION_SECONDS,))

    def admit(self, job_id, kind, *, project_id=None, media_names=()):
        with self.store.connection(write=True) as db:
            if project_id is not None:
                require_id(project_id)
                row = db.execute("SELECT archived FROM projects WHERE id=?", (project_id,)).fetchone()
                if row is None or row[0]:
                    raise ProjectError("The render project is not available.", 409)
            self._expire(db)
            admitted=db.execute("""
                INSERT OR IGNORE INTO studio_render_journal (id,kind,state,updated_at,project_id)
                VALUES (?,?,'pending',?,?)
            """, (job_id, kind, time.time(), project_id)).rowcount == 1
            if admitted:
                from media_catalog import MediaCatalog,reserve_reference
                cat=MediaCatalog(self.store)
                for name in media_names:
                    rows=[cat._row(db,ns,name) for ns in ('input','mask','upload')];rows=[r for r in rows if r]
                    if rows:
                        if len({r[0] for r in rows})!=1:raise ProjectError("Conflicting render inputs.",409)
                        reserve_reference(db,'job',job_id,'input:'+name,rows[0][0])
            return admitted

    def running(self, job_id):
        self._move(job_id, "running", ("pending",))

    def cancelling(self, job_id):
        self._move(job_id, "cancelling", ("running",))

    def _move(self, job_id, state, prior):
        slots = ",".join("?" for _ in prior)
        with self.store.connection(write=True) as db:
            db.execute(f"""
                UPDATE studio_render_journal SET state=?,updated_at=?
                WHERE id=? AND state IN ({slots})
            """, (state, time.time(), job_id, *prior))

    def _retain_results(self,db,job_id,images):
        from media_catalog import MediaCatalog,reserve_reference
        cat=MediaCatalog(self.store)
        for image in images:
            n=image.get('filename')
            if not isinstance(n,str):continue
            rows=[cat._row(db,ns,n) for ns in ('result','output')];rows=[r for r in rows if r]
            if rows:reserve_reference(db,'job',job_id,'output:'+n,rows[0][0])

    def checkpoint(self, job_id, images):
        with self.store.connection(write=True) as db:
            self._retain_results(db,job_id,images)
            db.execute("""
                UPDATE studio_render_journal SET results_json=?,updated_at=?
                WHERE id=? AND state IN ('running','cancelling')
            """, (_references(images), time.time(), job_id))

    def finish(self, job_id, outcome, images, *, error_code=None, errors=None, history_error=False):
        if outcome not in _TERMINAL:
            raise ValueError("Invalid render outcome.")
        with self.store.connection(write=True) as db:
            self._retain_results(db,job_id,images)
            db.execute("""
                UPDATE studio_render_journal SET state=?,updated_at=?,results_json=?,error_code=?,partial_errors_json=?,history_error=?
                WHERE id=? AND state IN ('pending','running','cancelling')
            """, (outcome, time.time(), _references(images), error_code if outcome == "failed" and error_code in FAILURE_MESSAGES else None, json.dumps(partial_errors(errors),separators=(",",":")), int(bool(history_error)), job_id))

    def status(self, job_id):
        with self.store.connection() as db:
            row = db.execute("""
                SELECT state,results_json,error_code,partial_errors_json,history_error FROM studio_render_journal WHERE id=? AND updated_at>=?
            """, (job_id, time.time() - _RETENTION_SECONDS)).fetchone()
        if row is None:
            return None
        state, results, error_code, errors, history_error = row
        result = {"finished": state not in _ACTIVE, "state": state if state in _ACTIVE else "finished",
                  "cancelling": state == "cancelling", "images": json.loads(results)}
        if state in _TERMINAL:
            result["outcome"] = state
        if errors and json.loads(errors):
            result["errors"] = display_partial_errors(json.loads(errors))
        if history_error:
            result["history_error"] = True
        if state == "cancelled":
            result["cancelled"] = True
        if state == "interrupted":
            result["error"] = "Studio restarted before this render finished. Submit it again to retry."
        if state == "failed":
            result["error"] = FAILURE_MESSAGES.get(error_code, "This render did not complete successfully.")
        return result
