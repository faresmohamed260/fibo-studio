"""Select sources without changing the installer payload or its checks."""
from dataclasses import replace
from ipaddress import IPv4Address, IPv4Network
import json
from pathlib import Path
import re
import ssl
from urllib.parse import urlsplit, unquote
from urllib.request import HTTPRedirectHandler, HTTPSHandler, ProxyHandler, build_opener

GH = "https://github.com/faresmohamed260/fibo-studio-runtime-mirror/releases/download/"
HF = "https://huggingface.co/faresmohamed260/fibo-studio-model-mirror-pilot/resolve/"
GITHUB_CDN = {"release-assets.githubusercontent.com", "objects.githubusercontent.com",
              "github-releases.githubusercontent.com"}
LOCAL_NETS = tuple(map(IPv4Network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))


def _https(value):
    u = urlsplit(value)
    if (u.scheme != "https" or not u.hostname or u.username is not None or
            u.password is not None or u.fragment or "\\" in value or
            any(ord(c) < 33 for c in value)):
        raise ValueError("Expected a trusted HTTPS download URL.")
    return u


def _origin(u):
    return u.scheme, u.hostname, u.port or 443


def _request_url(request):
    return request if isinstance(request, str) else request.full_url


def resolve_lan_artifacts(artifacts, routes, *, allowed_origin):
    origin = _https(allowed_origin)
    if origin.path not in ("", "/") or origin.query:
        raise ValueError("LAN origin must not contain a path or query.")
    artifacts = tuple(artifacts)
    if set(routes) != {a.id for a in artifacts if not a.bundled}:
        raise ValueError("LAN routes must cover every unbundled installer artifact.")
    result = []
    for artifact in artifacts:
        if artifact.bundled:
            result.append(artifact)
            continue
        url = routes[artifact.id]
        route = _https(url)
        if _origin(route) != _origin(origin) or not route.path or route.query:
            raise ValueError("LAN route is outside the approved mirror.")
        result.append(replace(artifact, source=url))
    return tuple(result)


def lan_transport(allowed_origin, *, cafile=None, open_url=None):
    approved = _origin(_https(allowed_origin))

    class NoRedirect(HTTPRedirectHandler):
        def redirect_request(self, *args, **kwargs):
            return None

    if open_url is None:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        ctx.load_verify_locations(cafile=str(cafile))
        open_url = build_opener(ProxyHandler({}), HTTPSHandler(context=ctx), NoRedirect()).open

    def fetch(request, **kwargs):
        if _origin(_https(_request_url(request))) != approved:
            raise ValueError("LAN mode refuses a non-LAN destination.")
        response = open_url(request, **kwargs)
        if 300 <= response.status < 400:
            response.close()
            raise OSError("The LAN mirror returned a redirect.")
        return response
    return fetch


def _public_url(url):
    u = _https(url)
    path = unquote(u.path)
    if (u.query or any(part in (".", "..") for part in path.split("/")) or
            not (url.startswith(GH) or
                 (url.startswith(HF) and re.match(r"[0-9a-f]{40}/", url[len(HF):])))):
        raise ValueError("Installer download is not in a pinned Studio public mirror.")
    return url


def public_components(docs, originals):
    manifest = json.loads((Path(docs) / "first-run-mirror-coverage-qa.json").read_text(encoding="utf-8"))
    if manifest["missing_from_mirrors"]:
        raise ValueError("Installer public mirror inventory is incomplete.")
    rows = manifest["runtime"] + manifest["models"] + manifest["qwen_support"]
    by_digest = {row["sha256"]: row for row in rows}
    if len(by_digest) != len(rows):
        raise ValueError("Duplicate public mirror pin.")
    result = []
    for c in originals:
        a = c.artifact
        if a.bundled:
            result.append(c)
            continue
        row = by_digest.get(a.sha256)
        if row is None or a.bytes != row["bytes"]:
            raise ValueError(f"No matching public mirror pin: {a.id}.")
        result.append(replace(c, artifact=replace(a, source=_public_url(row["url"]))))
    return tuple(result)


def public_transport(components):
    allowed = {c.artifact.source for c in components if not c.artifact.bundled}

    def hf(host):
        return host == "huggingface.co" or host.endswith((".hf.co", ".huggingface.co"))

    class MirrorRedirect(HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            old, new = _https(req.full_url), _https(newurl)
            if (new.port not in (None, 443) or not (
                    (old.hostname in GITHUB_CDN | {"github.com"} and new.hostname in GITHUB_CDN) or
                    (hf(old.hostname) and hf(new.hostname)))):
                raise OSError("Public mirror redirected outside its approved CDN.")
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    opener = build_opener(ProxyHandler({}), MirrorRedirect()).open

    def fetch(request, **kwargs):
        if _request_url(request) not in allowed:
            raise ValueError("Unapproved public download.")
        return opener(request, **kwargs)
    return fetch


def load_lan_configuration(bundle_root):
    root = Path(bundle_root).resolve(strict=True)
    sidecar = root / "lan-test-source.json"
    if not sidecar.exists() and not sidecar.is_symlink():
        return None
    if sidecar.is_symlink() or sidecar.resolve().parent != root or not sidecar.is_file() or sidecar.stat().st_size > 4096:
        raise ValueError("Invalid LAN test configuration.")
    config = json.loads(sidecar.read_text(encoding="utf-8"))
    if not isinstance(config, dict) or set(config) != {"format", "origin"} or config["format"] != "studio-lan-test-v1":
        raise ValueError("Invalid LAN test configuration.")
    origin = config["origin"]
    url = _https(origin)
    address = IPv4Address(url.hostname)
    if not any(address in net for net in LOCAL_NETS) or url.path not in ("", "/") or url.query:
        raise ValueError("LAN test requires an explicit private IPv4 mirror.")
    certificate = root / "lan-test-certificate.pem"
    if certificate.is_symlink() or certificate.resolve().parent != root or not certificate.is_file():
        raise ValueError("LAN test certificate is missing.")
    return origin.rstrip("/"), certificate


def setup_sources(docs, originals, lan):
    public = public_components(docs, originals)
    if lan is None:
        return public, public_transport(public)
    origin, cafile = lan
    routes = {c.artifact.id: f"{origin}/{c.artifact.sha256}" for c in public if not c.artifact.bundled}
    artifacts = resolve_lan_artifacts((c.artifact for c in public), routes, allowed_origin=origin)
    components = tuple(replace(c, artifact=a) for c, a in zip(public, artifacts, strict=True))
    return components, lan_transport(origin, cafile=cafile)
