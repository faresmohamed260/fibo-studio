"""Verify, resume and promote approved first-run artifacts.

The caller owns the setup lock, resolved private cache, release destinations,
and explicit approval. These operations never enumerate or remove user data.
"""
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import tempfile
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from first_run_progress import check_pause, report_bytes

_BLOCK = 256 * 1024


class TransferError(RuntimeError):
    def __init__(self, component, repair):
        super().__init__(f"{component}: {repair}")
        self.component = component
        self.repair = repair


class HTTPSOnly(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        dest = urlsplit(newurl)
        if dest.scheme != "https" or dest.username is not None or dest.password is not None:
            raise OSError("Refusing an insecure artifact redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def verified(path, artifact):
    try:
        if not path.is_file() or path.stat().st_size != artifact.bytes:
            return False
        with path.open("rb") as stream:
            return hashlib.file_digest(stream, "sha256").hexdigest() == artifact.sha256
    except OSError:
        return False


def _usable_tag(tag):
    return bool(tag and len(tag) <= 512 and tag[0] == '"' and tag[-1] == '"' and "\r" not in tag and "\n" not in tag)


def _validator(meta, part, artifact):
    try:
        saved = json.loads(meta.read_text(encoding="utf-8"))
        tag = saved["etag"]
        size = part.stat().st_size
        if saved["source"] == artifact.source and 0 < size < artifact.bytes and _usable_tag(tag):
            return size, tag
    except (OSError, ValueError, TypeError, KeyError):
        pass
    return 0, None


def acquire(plan, artifact, cache_root, *, open_response=None):
    """Return a verified local artifact, or fetch only an approved artifact.

    Each request is bounded by the manifest length. A partial read can survive
    interruption only with an origin validator; all final bytes are rehashed.
    open_response is a test seam; production uses HTTPS and refuses downgrade.
    """
    if plan.status != "approved":
        raise TransferError(artifact.id, "Review and approve the setup plan before downloading.")
    root = Path(cache_root)
    if len(artifact.sha256) != 64 or any(x not in "0123456789abcdef" for x in artifact.sha256):
        raise TransferError(artifact.id, "Use a valid release manifest.")
    known = root / artifact.sha256
    if verified(known, artifact):
        return known
    if artifact not in plan.approved_downloads:
        raise TransferError(artifact.id, "The cached file changed. Recheck the download plan and approve again.")
    part = root / (artifact.sha256 + ".part")
    meta = root / (artifact.sha256 + ".resume.json")
    root.mkdir(parents=True, exist_ok=True)

    def reset_partial():
        part.unlink(missing_ok=True)
        meta.unlink(missing_ok=True)

    if verified(part, artifact):
        part.replace(known)
        meta.unlink(missing_ok=True)
        return known
    offset, tag = _validator(meta, part, artifact)
    if not offset:
        reset_partial()
    req = Request(artifact.source, headers={"Accept-Encoding": "identity"})
    if offset:
        req.add_header("Range", f"bytes={offset}-")
        req.add_header("If-Range", tag)
    opener = open_response or build_opener(HTTPSOnly()).open
    new_tag = None
    try:
        check_pause()
        with opener(req, timeout=30) as response:
            new_tag = response.headers.get("ETag")
            if response.headers.get("Content-Encoding", "identity").lower() != "identity":
                raise TransferError(artifact.id, "Retry using the unencoded pinned file.")
            if response.status == 206:
                wanted = f"bytes {offset}-{artifact.bytes - 1}/{artifact.bytes}"
                if not offset or new_tag != tag or response.headers.get("Content-Range") != wanted:
                    reset_partial()
                    raise TransferError(artifact.id, "The remote file changed; retry to restart this file.")
            elif response.status == 200:
                # A changed validator or origin that ignores Range requires a fresh file.
                if offset:
                    reset_partial()
                offset = 0
            else:
                raise TransferError(artifact.id, "The source returned an unexpected response. Retry this file.")
            if _usable_tag(new_tag):
                meta.write_text(json.dumps({"source": artifact.source, "etag": new_tag}), encoding="utf-8")
            with part.open("ab" if offset else "wb") as out:
                total = offset
                report_bytes(total, artifact.bytes)
                while True:
                    check_pause()
                    try:
                        chunk = response.read(min(_BLOCK, artifact.bytes - total + 1))
                    except http.client.IncompleteRead as exc:
                        if exc.partial and total + len(exc.partial) < artifact.bytes:
                            out.write(exc.partial)
                        raise
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > artifact.bytes:
                        break
                    out.write(chunk)
                    report_bytes(total, artifact.bytes)
                out.flush()
                os.fsync(out.fileno())
            if total > artifact.bytes:
                reset_partial()
                raise TransferError(artifact.id, "Source size exceeded the approved file size. Retry the pinned file.")
            if total != artifact.bytes:
                if not _usable_tag(new_tag):
                    reset_partial()
                raise TransferError(artifact.id, "Download was interrupted. Retry to recover this file.")
    except (OSError, http.client.HTTPException) as exc:
        if not _usable_tag(new_tag) and not offset:
            reset_partial()
        raise TransferError(artifact.id, "Download or staging failed. Check the connection and free space, then retry.") from exc
    if not verified(part, artifact):
        reset_partial()
        raise TransferError(artifact.id, "Checksum mismatch. Retry the exact pinned file.")
    part.replace(known)
    meta.unlink(missing_ok=True)
    return known


def activate_verified(cache_file, destination, artifact):
    """Atomically replace only the requested component after verifying the copy."""
    destination = Path(destination)
    if verified(destination, artifact):
        return False
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=destination.parent, prefix=".studio-component-",
                                     delete=False) as stream:
        staged = Path(stream.name)
        try:
            with Path(cache_file).open("rb") as src:
                shutil.copyfileobj(src, stream, _BLOCK)
            stream.flush()
            os.fsync(stream.fileno())
        except BaseException:
            stream.close()
            staged.unlink(missing_ok=True)
            raise
    try:
        if not verified(staged, artifact):
            raise TransferError(artifact.id, "Cached bytes changed. Verify or redownload this component.")
        staged.replace(destination)
        return True
    finally:
        staged.unlink(missing_ok=True)
