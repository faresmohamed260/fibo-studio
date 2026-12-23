"""Local, per-process shutdown signaling; never expose a shutdown URL."""
import asyncio
import json
import os
from pathlib import Path
import uuid

from studio_logging import event


class StopControl:
    def __init__(self, directory):
        self.directory = Path(directory)
        self.pid = os.getpid()
        self.token = uuid.uuid4().hex
        self.manifest = self.directory / "studio-stop.json"
        self.request = self.directory / f"studio-stop-{self.token}.request"

    def publish(self):
        self.directory.mkdir(parents=True, exist_ok=True)
        pending = self.directory / f"studio-stop-{self.token}.tmp"
        pending.write_text(json.dumps({"pid": self.pid, "token": self.token}), encoding="ascii")
        pending.replace(self.manifest)

    async def wait(self):
        while not self.request.is_file():
            await asyncio.sleep(.15)
        event("studio_local_stop_requested")

    def close(self):
        try:
            saved = json.loads(self.manifest.read_text(encoding="ascii"))
            if saved == {"pid": self.pid, "token": self.token}:
                self.manifest.unlink(missing_ok=True)
        except (OSError, ValueError):
            pass
        self.request.unlink(missing_ok=True)
