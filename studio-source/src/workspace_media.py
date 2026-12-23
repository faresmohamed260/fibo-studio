"""Studio workspace media, separate from public imports and finished output."""
from pathlib import Path
import hashlib
import os
import uuid

def private_folder(public_root, kind):
    return Path(public_root).parent / "projects" / "workspace-media" / kind

def input_path(uploads, name):
    # IDs are validated by callers. Project references retain stable IDs.
    for folder in ("masks", "inputs"):
        path = private_folder(uploads, folder) / name
        if path.is_file():
            return path
    return Path(uploads) / name

def result_path(outputs, name):
    path = private_folder(outputs, "results") / name
    return path if path.is_file() else Path(outputs) / name

def result_target(outputs, name):
    root = private_folder(outputs, "results")
    root.mkdir(parents=True, exist_ok=True)
    return root / name

def content_id(path):
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def publish(source, folder, *, move=False):
    """Name immutable payloads by content. Links give workspace and Library independent lifetimes."""
    source, folder = Path(source), Path(folder)
    digest = content_id(source)
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / (digest[:32] + ".png")
    try:
        os.link(source, target)
    except FileExistsError:
        if content_id(target) != digest:
            raise OSError("Media ID collision.")
    if move:
        source.unlink()
    return target

def workspace_source(source, uploads):
    return publish(source, private_folder(uploads, "inputs")).name
