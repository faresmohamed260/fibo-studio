"""Local-only credential management for Studio Settings."""
import asyncio
import json
import re

from aiohttp import ClientError, ClientSession, ClientTimeout, web

from gemini_transport import MODEL
from studio_secrets import gemini_key, GEMINI_API_KEY, write_secret

ROUTE = "/local/settings/gemini-key"
KEY_FORMAT = re.compile(r"[A-Za-z0-9_-]{20,200}\Z")
MODEL_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}"

def can_manage(request, port):
    transport = request.transport
    peer = transport.get_extra_info("peername") if transport else None
    local = transport.get_extra_info("sockname") if transport else None
    loopback = {"127.0.0.1", "::1"}
    return bool(peer and local and peer[0] in loopback and local[0] in loopback
                and request.host.lower() in {f"127.0.0.1:{port}", f"localhost:{port}"}
                and not any(h in request.headers for h in
                            ("Forwarded", "X-Forwarded-For", "X-Forwarded-Host", "X-Forwarded-Proto")))

async def verify_key(key):
    try:
        async with ClientSession(timeout=ClientTimeout(total=10), trust_env=False) as client:
            async with client.get(MODEL_URL, headers={"x-goog-api-key": key}, allow_redirects=False) as reply:
                if reply.status == 200:
                    return None, 200
                if reply.status in {400, 401, 403}:
                    return "Google didn’t accept this key for the configured Gemini model.", 422
                if reply.status == 429:
                    return "Google is rate-limiting requests. Try again shortly.", 503
                return "Gemini could not verify the key right now.", 502
    except (TimeoutError, ClientError):
        return "Gemini could not be reached. Try again shortly.", 503

class GeminiSettings:
    def __init__(self, port, *, path=None, verify=verify_key):
        self.port = port
        self.path = path
        self.verify = verify
        self.lock = asyncio.Lock()

    def register(self, app):
        app.router.add_get(ROUTE, self.status, allow_head=False)
        app.router.add_post(ROUTE, self.update)

    def reply(self, request, *, error=None, status=200):
        result = {"configured": bool(gemini_key(self.path)),
                  "can_manage": can_manage(request, self.port)}
        if error is not None:
            result["error"] = error
        return web.json_response(result, status=status, headers={"Cache-Control": "no-store"})

    async def status(self, request):
        return self.reply(request)

    async def update(self, request):
        if (not can_manage(request, self.port)
                or request.headers.getall("Origin", []) != [f"http://{request.host.lower()}"]
                or request.headers.get("Sec-Fetch-Site") not in {None, "same-origin"}):
            return self.reply(request, error="Manage keys from Studio on WANDA.", status=403)
        if (request.content_type != "application/json" or request.content_length is None
                or not 1 <= request.content_length <= 1024):
            return self.reply(request, error="Invalid settings request.", status=400)
        try:
            data = json.loads(await request.read())
        except (ValueError, UnicodeError):
            return self.reply(request, error="Invalid settings request.", status=400)
        if data == {"action": "remove"}:
            key = None
        elif (isinstance(data, dict) and set(data) == {"action", "key"}
              and data["action"] == "save" and isinstance(data["key"], str)
              and KEY_FORMAT.fullmatch(data["key"])):
            key = data["key"]
        else:
            return self.reply(request, error="Enter a valid Gemini API key.", status=400)
        if self.lock.locked():
            return self.reply(request, error="A key change is already in progress.", status=409)
        async with self.lock:
            if key is not None:
                error, status = await self.verify(key)
                if error:
                    return self.reply(request, error=error, status=status)
            try:
                write_secret(GEMINI_API_KEY, key, path=self.path)
            except (OSError, ValueError, UnicodeError):
                return self.reply(request, error="Could not update the private key file.", status=500)
        return self.reply(request)
