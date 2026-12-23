"""Durable intents bridging media unlink/rename and JSON membership updates.

The original is removed only while the caller holds the project write boundary.
Metadata changes happen after that irreversible step. Recovery never unlinks a
live original; it aborts an unstarted intent or reconciles an already-removed
original. A pending intent survives process termination until finalization.
"""
import hashlib
import json
import os
import re
from pathlib import Path

ID = re.compile(r"[0-9a-f]{32}")
MEDIA = re.compile(r"[A-Za-z0-9_-]{1,240}\.png")


class DeletionJournal:
    def __init__(self, root):
        self.root = Path(root) / ".deletion-intents"
        self.root.mkdir(exist_ok=True)
        if self.root.is_symlink():
            raise ValueError("Invalid media deletion journal.")

    def path(self, kind, name):
        key = hashlib.sha256(f"{kind}:{name}".encode()).hexdigest()
        return self.root / (key + ".json")

    def validate(self, record):
        if not isinstance(record, dict) or set(record) != {"kind", "name", "runs", "size", "mtime_ns"}:
            raise ValueError("Invalid pending media deletion record.")
        kind, name = record["kind"], record["name"]
        if (not isinstance(name, str) or kind not in ("upload", "output", "saved")
            or not (ID.fullmatch(name) if kind == "saved" else MEDIA.fullmatch(name))):
            raise ValueError("Invalid pending media deletion target.")
        if (not isinstance(record["runs"], list)
            or any(not isinstance(r, str) or not ID.fullmatch(r) for r in record["runs"])
            or (kind != "output" and record["runs"])
            or type(record["size"]) is not int or record["size"] < 0
            or type(record["mtime_ns"]) is not int):
            raise ValueError("Invalid pending media deletion metadata.")
        return record

    def begin(self, kind, name, *, runs=(), size=0, mtime_ns=0):
        record = self.validate(dict(kind=kind, name=name, runs=list(runs),
                                    size=size, mtime_ns=mtime_ns))
        destination = self.path(kind, name)
        if destination.exists():
            raise ValueError("A previous deletion is still awaiting recovery.")
        tmp = destination.with_suffix(".tmp")
        try:
            with tmp.open("w", encoding="utf-8") as stream:
                json.dump(record, stream, ensure_ascii=False)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(tmp, destination)
        finally:
            tmp.unlink(missing_ok=True)
        return record

    def finish(self, record):
        self.validate(record)
        self.path(record["kind"], record["name"]).unlink(missing_ok=True)

    def pending(self):
        # A .tmp left before the atomic publish cannot precede any unlink.
        for tmp in self.root.glob("*.tmp"):
            if re.fullmatch(r"[a-f0-9]{64}\.tmp", tmp.name) and not tmp.is_symlink():
                tmp.unlink(missing_ok=True)
        for path in sorted(self.root.glob("*.json")):
            if path.is_symlink():
                raise ValueError("Invalid pending media deletion record.")
            record = self.validate(json.loads(path.read_text(encoding="utf-8")))
            if path != self.path(record["kind"], record["name"]):
                raise ValueError("Invalid pending media deletion record.")
            yield record

