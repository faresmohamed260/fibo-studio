"""Local, bounded diagnostics. Callers pass metadata, not messages or payloads."""
import contextvars
import json
import logging
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
import os
import time
import uuid

from aiohttp import web
from paths import LOGS

log = logging.getLogger("fibo.events")
log.addHandler(logging.NullHandler())
log.propagate = False
request_id = contextvars.ContextVar("studio_request_id", default=None)
METHODS = {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"}


class EventFile(RotatingFileHandler):
    def handleError(self, record):
        # Logging failures must neither stop Studio nor print record contents.
        self.failure = True


def configure(directory=LOGS, *, max_bytes=2 * 1024 * 1024, backups=3):
    for handler in list(log.handlers):
        log.removeHandler(handler)
        handler.close()
    try:
        directory.mkdir(parents=True, exist_ok=True)
        handler = EventFile(directory / "studio.jsonl", maxBytes=max_bytes,
                            backupCount=backups, encoding="utf-8")
        handler.failure = False
        log.addHandler(handler)
    except OSError:
        log.addHandler(logging.NullHandler())
        return False
    log.setLevel(logging.INFO)
    return True


def event(name, level=logging.INFO, *, error=None, **fields):
    record = {"time": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
              "level": logging.getLevelName(level), "event": name, "pid": os.getpid()}
    if request_id.get():
        record["request_id"] = request_id.get()
    if error is not None:
        record["error_type"] = type(error).__name__
    record.update(fields)
    log.log(level, json.dumps(record, ensure_ascii=True, separators=(",", ":")))


@web.middleware
async def request_events(request, handler):
    rid = uuid.uuid4().hex
    token = request_id.set(rid)
    start = time.perf_counter()
    resource = request.match_info.route.resource
    route = resource.canonical if resource is not None else None
    method = request.method if request.method in METHODS else "OTHER"
    status = None
    try:
        response = await handler(request)
        status = response.status
        if not response.prepared:
            response.headers["X-Request-ID"] = rid
        return response
    except web.HTTPException as error:
        status = error.status
        error.headers["X-Request-ID"] = rid
        raise
    except Exception as error:
        status = 500
        event("request_unhandled", logging.ERROR, error=error, route=route, method=method)
        return web.json_response({"error": "Studio could not complete the request."},
                                 status=500, headers={"X-Request-ID": rid})
    finally:
        if status is not None and route is not None and (status >= 400 or method in
                                                        {"POST", "PUT", "PATCH", "DELETE"}):
            level = logging.ERROR if status >= 500 else logging.WARNING if status >= 400 else logging.INFO
            event("request_finished", level, route=route, method=method, status=status,
                  duration_ms=round((time.perf_counter() - start) * 1000))
        request_id.reset(token)
