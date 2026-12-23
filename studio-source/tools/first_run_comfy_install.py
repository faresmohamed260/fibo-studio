"""Activate the pinned ComfyUI source tree inside the managed AI runtime.

setup_flow authenticates the archive against its approved fingerprint first.
This module never starts ComfyUI or changes a system installation.
"""
import os
from pathlib import Path, PureWindowsPath
import re
import shutil
import stat
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

from first_run_flow import _destination

COMFY_LOCATION = "runtime/ai/ComfyUI"
SOURCE_LIMIT = 192 << 20


def _same(existing, archive, entry):
    if not existing.is_file() or existing.stat().st_size != entry.file_size:
        return False
    with existing.open("rb") as current, archive.open(entry) as source:
        while block := source.read(1 << 16):
            if current.read(len(block)) != block:
                return False
        return not current.read(1)


def install_comfy_source(archive, install_root, commit):
    """Validate archive names and bounds; repair only files from the pinned source."""
    if not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise ValueError("ComfyUI requires an exact source revision.")
    root = Path(install_root).resolve(strict=True)
    prefix = f"ComfyUI-{commit}"
    with ZipFile(archive) as bundle:
        files = {}
        seen = set()
        total = 0
        for entry in bundle.infolist():
            pieces = entry.filename.rstrip("/").split("/")
            mode = stat.S_IFMT(entry.external_attr >> 16)
            if (pieces[0] != prefix or entry.flag_bits & 1 or
                    entry.compress_type not in (ZIP_STORED, ZIP_DEFLATED) or
                    mode not in (0, stat.S_IFDIR if entry.is_dir() else stat.S_IFREG)):
                raise ValueError("Unexpected ComfyUI archive contents.")
            if any(not part or part in (".", "..") or part.endswith((".", " ")) or
                   not re.fullmatch(r"[A-Za-z0-9_.+ ()&-]+", part) or PureWindowsPath(part).is_reserved()
                   for part in pieces):
                raise ValueError("ComfyUI archive contains an invalid Windows path.")
            if entry.is_dir():
                continue
            key = "/".join(pieces[1:])
            if len(pieces) < 2 or key.casefold() in seen:
                raise ValueError("ComfyUI archive contains a duplicate or invalid file.")
            seen.add(key.casefold())
            total += entry.file_size
            if total > SOURCE_LIMIT or len(files) >= 10000:
                raise ValueError("ComfyUI archive exceeds its allowed installation footprint.")
            files[key] = entry
        if not {"main.py", "requirements.txt", "LICENSE"} <= files.keys():
            raise ValueError("The pinned ComfyUI source is incomplete.")
        for name in seen:
            parts = name.split("/")
            if any("/".join(parts[:i]) in seen for i in range(1, len(parts))):
                raise ValueError("ComfyUI archive contains conflicting paths.")
        destinations = {
            _destination(root, f"{COMFY_LOCATION}/{path}", allow_display_names=True): entry
            for path, entry in files.items()
        }
        repaired = 0
        for target, entry in destinations.items():
            if _same(target, bundle, entry):
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = None
            try:
                with NamedTemporaryFile(dir=target.parent, prefix=".studio-install-", delete=False) as out:
                    temporary = Path(out.name)
                    with bundle.open(entry) as source:
                        shutil.copyfileobj(source, out, 1 << 16)
                os.replace(temporary, target)
                repaired += 1
            finally:
                if temporary is not None:
                    temporary.unlink(missing_ok=True)
        return repaired

def comfy_source_component(pin):
    """Use the reviewed publisher archive, never a system ComfyUI checkout."""
    from first_run_flow import Component
    from first_run_plan import Artifact

    artifact = Artifact("comfyui-source", pin["source"], pin["bytes"], pin["sha256"],
                        pin["bytes"], activation_bytes=SOURCE_LIMIT)
    return Component(artifact, "runtime/packages/comfyui-source.zip",
                     lambda archive, root: install_comfy_source(archive, root, pin["commit"]))
