"""First-run HTTP checks for an installer-owned, disposable Studio instance.

The caller owns process startup, port binding, and disposal of the data folder.
Never point these state-changing checks at a running personal Studio.
"""
import http.client
import json
import re
import struct
import time
from uuid import uuid4

from first_run_flow import REQUIRED_CAPABILITIES
from first_run_readiness import studio_capabilities


class StudioProbe:
    def __init__(self, port):
        if type(port) is not int or not (1 <= port <= 65535):
            raise ValueError("Invalid loopback port for Studio verification")
        self.port = port

    def request(self, path, data=None, method="GET"):
        body = json.dumps(data).encode("utf-8") if data is not None else None
        headers = {"Content-Type": "application/json"} if body is not None else {}
        return self._request(path, method, body, headers)

    def upload_png(self, png):
        if not isinstance(png, bytes) or not png or len(png) > 1024 * 1024:
            raise ValueError("Expected a small setup verification image.")
        boundary = "setup-" + uuid4().hex
        headers = {"Content-Type": f"multipart/form-data; boundary={boundary}"}
        prefix = (f"--{boundary}\r\n"
                  'Content-Disposition: form-data; name="files"; filename="setup.png"\r\n'
                  "Content-Type: image/png\r\n\r\n").encode("ascii")
        body = prefix + png + f"\r\n--{boundary}--\r\n".encode("ascii")
        uploaded = self._request("/gradio_api/upload", "POST", body, headers)
        return uploaded[0] if isinstance(uploaded, list) and len(uploaded) == 1 else None

    def _request(self, path, method, body, headers):
        # HTTPConnection contacts loopback directly without following redirects
        # or consulting machine proxy configuration.
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request(method, path, body=body, headers=headers)
            res = conn.getresponse()
            if not (200 <= res.status < 300):
                raise RuntimeError(f"Studio verification request failed ({res.status})")
            raw = res.read(4 * 1024 * 1024 + 1)
            if len(raw) > 4 * 1024 * 1024:
                raise RuntimeError("Studio verification response is unexpectedly large")
            if res.getheader("Content-Type", "").split(";")[0].strip() == "application/json":
                return json.loads(raw)
            return raw
        finally:
            conn.close()

    def editor(self):
        health = self.request("/health")
        if health.get("editor_ready") is not True:
            raise RuntimeError("The editor is not ready")
        if b'type="module"' not in self.request("/"):
            raise RuntimeError("Studio's editor page is incomplete")
        project = self.request("/local/projects", {
            "name": f"Setup verification {uuid4().hex[:8]}", "width": 256, "height": 256,
        }, "POST")
        project_id = project.get("id", "")
        if not isinstance(project_id, str) or not re.fullmatch(r"[a-f0-9]{32}", project_id):
            raise RuntimeError("Studio returned an invalid verification project")
        path = "/local/projects/" + project_id
        document = {**project["document"], "name": project["document"]["name"] + " saved"}
        saved = self.request(path, {"expected_revision": project["revision"], "document": document}, "PUT")
        reopened = self.request(path)
        png = self.request(path + "/composite")
        # The editor probe checks the output format and canvas size; the GPU
        # proof separately decodes and checks the resulting edited image.
        good_png = (isinstance(png, bytes) and png[:16] == bytes.fromhex("89504e470d0a1a0a0000000d49484452")
                    and len(png) >= 33 and struct.unpack(">II", png[16:24]) == (256, 256))
        return {"save": saved.get("revision") == project["revision"] + 1 and saved.get("document") == document,
                "reopen": reopened.get("revision") == saved.get("revision") and reopened.get("document") == saved.get("document")
                          and isinstance(reopened.get("document"), dict),
                "export": good_png}

    def capabilities(self):
        return studio_capabilities(self.request("/health"))

    def wait_for_capabilities(self, timeout, *, clock=time.monotonic, pause=time.sleep):
        """Wait for a cold, owned worker without reporting a false pass."""
        if type(timeout) not in (int, float) or not 0 < timeout <= 600:
            raise ValueError("Use a bounded AI verification deadline.")
        deadline = clock() + timeout
        last = studio_capabilities({})
        while clock() < deadline:
            try:
                last = self.capabilities()
                if all(last[key]["ready"] is True for key in REQUIRED_CAPABILITIES):
                    return last
            except (OSError, RuntimeError, ValueError, http.client.HTTPException):
                # A live report is required on the latest attempt; never use
                # a previous partial report to claim readiness.
                last = studio_capabilities({})
            remaining = deadline - clock()
            if remaining <= 0:
                break
            pause(min(1, remaining))
        return last
