"""Owner of render admission, execution state, cancellation and public status."""
import asyncio
import json
import logging
import re
import time
import uuid
from threading import Event

from aiohttp import web
from studio_logging import event
from project_domain import ProjectError
from studio_render_journal import failure_code, FAILURE_MESSAGES, partial_errors, display_partial_errors


def without_removed_controls(data):
    """Accept empty legacy fields, never user-provided inference overrides."""
    for key in ("negative_prompt", "json_instruction", "vgl_json"):
        if key in data and (not isinstance(data[key], str) or data[key].strip()):
            raise ValueError(f"{key} is no longer supported. Use the prompt and selected VGL writer.")
    return {k:v for k,v in data.items() if k not in ("negative_prompt", "json_instruction", "vgl_json")}

class RenderQueue:
    def __init__(self, journal):
        self.journal = journal
        self.render_jobs = {}
        self.render_records = {}
        self.render_queue_lock = asyncio.Lock()
        self.active_history_runs = set()
        self.stopping = False

    def recover(self):
        self.journal.recover()

    def begin_stop(self):
        if self.stopping:
            return
        self.stopping = True
        active = [(job, record) for job, record in self.render_records.items() if record.get("task") is not None]
        for _, record in active:
            record["cancel"].set()
        for job, record in active:
            try:
                if record["state"] == "pending":
                    self.journal.finish(job, "cancelled", [])
                else:
                    self.journal.cancelling(job)
            except Exception as error:
                # Admission is closed and cancellation is already signalled. Always continue cleanup.
                event("shutdown_job_journal_failed", logging.WARNING, job_id=job, error=error)

    async def drain(self):
        tasks = [record["task"] for record in self.render_records.values() if "task" in record]
        if tasks:
            _, pending = await asyncio.wait(tasks, timeout=4)
            for task in pending:
                task.cancel()
            if pending:
                await asyncio.wait(pending, timeout=.25)

    def executing(self, job_id):
        return job_id in self.render_jobs

    def history_active(self, history_id):
        return history_id in self.active_history_runs

    def cancel_token(self, job_id):
        record = self.render_records.get(job_id)
        return record["cancel"] if record is not None else Event()

    def start_execution(self, job_id, history_id, cancel):
        if self.executing(job_id) or self.history_active(history_id):
            raise ValueError("This batch is already rendering.")
        self.render_jobs[job_id] = cancel
        self.active_history_runs.add(history_id)

    def finish_execution(self, job_id, history_id):
        self.render_jobs.pop(job_id, None)
        self.active_history_runs.discard(history_id)

    def checkpoint_image(self, job_id, image):
        record = self.render_records.get(job_id)
        if record is not None:
            record["images"].append(image)
            self.journal.checkpoint(job_id, record["images"])

    def report_outcome(self, job_id, outcome):
        record = self.render_records.get(job_id)
        if record is not None:
            record["outcome"].update(outcome)

    def execution_locked(self):
        return self.render_queue_lock.locked()

    def busy(self):
        return bool(self.active_history_runs or any(
            record["finished"] is None for record in self.render_records.values()))

    def prune_render_records(self):
        completed = sorted(
            (record["finished"], job_id) for job_id, record in self.render_records.items()
            if record["finished"] is not None
        )
        expiry = time.monotonic() - 4 * 60 * 60
        for index, (finished, job_id) in enumerate(completed):
            if finished < expiry or index < len(completed) - 32:
                del self.render_records[job_id]

    async def submit(self, request, *, operation, handler, preflight=None):
        if self.stopping:
            return web.json_response({"error": "Studio is shutting down."}, status=503)
        try:
            data = await request.json()
        except (ValueError, UnicodeError):
            return web.json_response({"error": "Expected a JSON object."}, status=400)
        if not isinstance(data, dict):
            return web.json_response({"error": "Expected a JSON object."}, status=400)
        try:
            data = without_removed_controls(data)
        except ValueError as error:
            return web.json_response({"error": str(error)}, status=400)
        job_id = data.get("job_id")
        if job_id is None and data.get("enqueue") is not True:
            job_id = data.get("preview_id") or uuid.uuid4().hex
        if not isinstance(job_id, str) or not re.fullmatch(r"[0-9a-f]{32}", job_id):
            return web.json_response({"error": "Invalid render job ID."}, status=400)
        if self.stopping:
            return web.json_response({"error": "Studio is shutting down."}, status=503)
        data["job_id"] = job_id
        self.prune_render_records()
        if job_id in self.render_records:
            return web.json_response({"error": "This render ID has already been submitted."}, status=409)
        if preflight is not None:
            try:
                await preflight(data, operation)
            except (ValueError, OSError) as error:
                return web.json_response({"error": str(error)}, status=400)
            # Header I/O yielded control: recheck ownership and lifecycle before admitting.
            if self.stopping:
                return web.json_response({"error": "Studio is shutting down."}, status=503)
            if job_id in self.render_records:
                return web.json_response({"error": "This render ID has already been submitted."}, status=409)
        if sum(record["finished"] is None for record in self.render_records.values()) >= 32:
            return web.json_response({"error": "The render queue is full."}, status=429)
        layer_token=data.get("layer_token")
        if layer_token and (not isinstance(layer_token,str) or not re.fullmatch(r"[0-9a-f]{32}",layer_token)):
            return web.json_response({"error":"Invalid layer ID."},status=400)
        project_id = data.pop("project_id", None)
        if operation=="edit" and layer_token and any(r["finished"] is None and r.get("layer_token")==layer_token
                                                     and r.get("project_id")==project_id for r in self.render_records.values()):
            return web.json_response({"error":"Finish the current layer operation before submitting another edit."},status=409)
        record = {"cancel": Event(), "images": [], "finished": None, "outcome": {}, "state": "pending",
                  "layer_token": layer_token, "project_id": project_id}
        try:
            from workspace_media import request_media_names
            media_names=request_media_names(data)
            kwargs={'project_id':project_id} if project_id is not None else {}
            if media_names:kwargs['media_names']=media_names
            admitted=self.journal.admit(job_id,operation,**kwargs)
        except ProjectError as error:
            return web.json_response({"error": str(error)}, status=error.status)
        if not admitted:
            return web.json_response({"error": "This render ID has already been submitted."}, status=409)
        self.render_records[job_id] = record

        queued_at = time.perf_counter()
        event("render_queued", job_id=job_id, operation=operation)
        async def run():
            started_at = None
            status = None
            try:
                async with self.render_queue_lock:
                    if self.stopping or record["cancel"].is_set():
                        return web.json_response({"images": [], "cancelled": True})
                    self.journal.running(job_id)
                    record["state"] = "running"
                    started_at = time.perf_counter()
                    event("render_started", job_id=job_id, operation=operation,
                          queue_ms=round((started_at - queued_at) * 1000))
                    response = await handler(data)
                    status = response.status
                    payload = json.loads(response.body)
                    if response.status >= 400:
                        record["outcome"].update(payload)
                    elif payload.get("cancelled"):
                        record["outcome"]["cancelled"] = True
                    if payload.get("errors"):
                        record["partial_errors"] = payload["errors"]
                        record["outcome"]["errors"] = display_partial_errors(partial_errors(payload["errors"]))
                    return response
            except asyncio.CancelledError:
                # An interrupted coroutine must not look like a successful job.
                if not record["cancel"].is_set():
                    record["outcome"]["error"] = "Studio interrupted this AI job. Check its status before retrying."
                else:
                    record["outcome"]["cancelled"] = True
                raise
            except Exception as error:
                event("render_unhandled", logging.ERROR, job_id=job_id, error=error)
                status = 500
                record["outcome"]["error"] = FAILURE_MESSAGES["job_failed"]
                return web.json_response({"error": record["outcome"]["error"]}, status=500)
            finally:
                record["state"] = "finished"
                record["finished"] = time.monotonic()
                record.pop("task", None)
                outcome = ("failed" if (status is not None and status >= 400) or record["outcome"].get("batch_error")
                           else "cancelled" if record["outcome"].get("cancelled") or (started_at is None and record["cancel"].is_set())
                           else "completed" if status is not None else "interrupted")
                terminal_details = {}
                if record.get("partial_errors"):
                    terminal_details["errors"] = record["partial_errors"]
                if record["outcome"].get("history_error"):
                    terminal_details["history_error"] = True
                if outcome == "failed":
                    code = failure_code(record["outcome"].get("error") or record["outcome"].get("batch_error"))
                    self.journal.finish(job_id, outcome, record["images"], error_code=code, **terminal_details)
                else:
                    self.journal.finish(job_id, outcome, record["images"], **terminal_details)
                record["terminal_outcome"] = outcome
                event("render_finished", logging.WARNING if outcome == "failed" else logging.INFO,
                      job_id=job_id, operation=operation, outcome=outcome, status=status,
                      render_ms=round((time.perf_counter() - started_at) * 1000) if started_at is not None else None)

        record["task"] = task = asyncio.create_task(run())
        if data.get("enqueue") is True:
            return web.json_response({"id": job_id, "state": "pending"}, status=202)
        # A browser refresh can close the HTTP connection while ComfyUI is still working.
        try:
            return await asyncio.shield(task)
        except asyncio.CancelledError:
            if task.cancelled() and record["outcome"].get("cancelled"):
                return web.json_response({"images": [], "errors": [], "cancelled": True})
            # A cancelled HTTP waiter is not a cancelled render. The receipt is useful
            # to callers that can still receive it; clients recover by their original ID.
            if not task.done():
                return web.json_response({"id": job_id, "state": record["state"]}, status=202)
            raise

    async def queue_status(self, request):
        jobs = [{"id": job_id, "state": record["state"],
                 "cancelling": record["cancel"].is_set(), "completed": len(record["images"])}
                for job_id, record in self.render_records.items() if record["finished"] is None]
        return web.json_response({"jobs": jobs}, headers={"Cache-Control": "no-store"})

    async def render_status(self, request):
        self.prune_render_records()
        record = self.render_records.get(request.match_info["job_id"])
        if record is None:
            saved = self.journal.status(request.match_info["job_id"])
            if saved is None:
                raise web.HTTPNotFound()
            return web.json_response(saved, headers={"Cache-Control": "no-store"})
        return web.json_response({
            "finished": record["finished"] is not None,
            "state": record["state"],
            "cancelling": record["cancel"].is_set(),
            "images": record["images"],
            **record["outcome"],
            **({"outcome": record["terminal_outcome"]} if "terminal_outcome" in record else {}),
        }, headers={"Cache-Control": "no-store"})

    async def cancel_render(self, request):
        job_id = request.match_info["job_id"]
        cancel = self.render_jobs.get(job_id)
        record = self.render_records.get(job_id)
        if cancel is None and record is not None and record["finished"] is None:
            cancel = record["cancel"]
        if cancel is None:
            return web.json_response({"error": "Render is no longer active."}, status=404)
        if request.query.get("pending_only") == "1" and (record is None or record["state"] != "pending"):
            return web.json_response({"error": "A job started before it could be removed. It is still running."}, status=409)
        if record is not None and record["state"] == "pending":
            self.journal.finish(job_id, "cancelled", [])
        elif record is not None:
            self.journal.cancelling(job_id)
        cancel.set()
        if record is not None and record["state"] == "pending":
            record["state"] = "finished"
            record["finished"] = time.monotonic()
            record["outcome"]["cancelled"] = True
            record["terminal_outcome"] = "cancelled"
            task = record.pop("task", None)
            if task is not None:
                task.cancel()
            return web.json_response({"cancelled": True})
        return web.json_response({"cancelling": True})
