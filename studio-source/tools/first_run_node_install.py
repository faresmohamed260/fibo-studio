"""Install the release-pinned custom-node source into an owned setup directory."""
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path, PureWindowsPath
import re
import stat
from tempfile import NamedTemporaryFile
from zipfile import ZIP_STORED, ZipFile

NODE_PATH = ("runtime", "comfy", "custom_nodes")
NODE_NAMES = {"fibo_vgl", "kandinsky-imagesr"}
SOURCE_SUFFIXES = {".py", ".json", ".toml", ".md", ".txt"}


def _checked_path(root, parts):
    path = root
    for piece in ("", *parts):
        if piece:
            path = path / piece
        try:
            info = path.lstat()
        except FileNotFoundError:
            continue
        if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0):
            raise ValueError("A managed node path points outside the installation.")
    return path


def _read_archive(raw, expected_count):
    files, folded = {}, set()
    with ZipFile(BytesIO(raw)) as bundle:
        members = bundle.infolist()
        if len(members) != expected_count:
            raise ValueError("Unexpected node bundle inventory.")
        for entry in members:
            name = entry.filename
            pieces = tuple(name.split("/"))
            if (len(pieces) < 5 or pieces[:3] != NODE_PATH or pieces[3] not in NODE_NAMES or
                    any(not re.fullmatch(r"[A-Za-z0-9_. +()-]+", part) or part in {".", ".."} or
                        part.endswith((".", " ")) or PureWindowsPath(part).is_reserved() for part in pieces) or
                    name.casefold() in folded or entry.compress_type != ZIP_STORED or
                    entry.flag_bits & 1 or stat.S_IFMT(entry.external_attr >> 16) != stat.S_IFREG or
                    not 0 < entry.file_size <= 1 << 20 or
                    (Path(pieces[-1]).suffix not in SOURCE_SUFFIXES and pieces[-1] != "LICENSE")):
                raise ValueError("Unexpected path or file type in the node bundle.")
            folded.add(name.casefold())
            body = bundle.read(entry)
            if b"\0" in body:
                raise ValueError("Only source files are allowed in the node bundle.")
            body.decode("utf-8")
            files[pieces] = body
    if any((*NODE_PATH, node, "__init__.py") not in files for node in NODE_NAMES):
        raise ValueError("The managed node bundle is incomplete.")
    return files


def _install_node_bundle(archive, root, manifest, destination_parts):
    """Materialize only the reviewed archive at an explicitly owned node path."""
    pin = manifest["custom_nodes"]
    approved = pin["bundle"]
    size, digest = approved["bytes"], approved["sha256"]
    if not 0 < size <= 2 << 20 or not re.fullmatch(r"[a-f0-9]{64}", digest):
        raise ValueError("Invalid pinned node bundle metadata.")
    with Path(archive).open("rb") as source:
        raw = source.read(size + 1)
    if len(raw) != size or sha256(raw).hexdigest() != digest:
        raise ValueError("Custom-node bundle failed verification. Replace it and retry.")
    files = _read_archive(raw, pin["expected_file_count"])
    root = Path(root).absolute()
    destinations = {_checked_path(root, (*destination_parts, *name[len(NODE_PATH):])): content
                    for name, content in files.items()}
    repaired = 0
    for target, content in destinations.items():
        if target.is_file() and target.stat().st_size == len(content) and target.read_bytes() == content:
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        temp_name = None
        try:
            with NamedTemporaryFile(dir=target.parent, prefix=".fibo-setup-", delete=False) as temp:
                temp_name = Path(temp.name)
                temp.write(content)
            os.replace(temp_name, target)
            repaired += 1
        finally:
            if temp_name is not None:
                temp_name.unlink(missing_ok=True)
    return repaired


def install_node_bundle(archive, install_root, manifest):
    """Run under the installer's single-owner lock; keep unrelated files intact."""
    return _install_node_bundle(archive, install_root, manifest, NODE_PATH)


def install_probe_nodes(install_root, probe_root):
    """Stage the app's pinned nodes in the fresh setup-owned ComfyUI base."""
    import json
    from first_run_flow import _destination

    manifest = _destination(install_root, "docs/first-run-ai-support-manifest.json")
    archive = _destination(install_root, "docs/setup-custom-nodes.zip")
    if not archive.is_file():
        raise ValueError("The managed installation is missing its verified custom-node archive.")
    return _install_node_bundle(archive, probe_root, json.loads(manifest.read_text(encoding="utf-8")),
                                ("comfy", "custom_nodes"))


def node_bundle_component(source, manifest):
    """Bind a release-provided HTTPS package location to the pinned activator."""
    from first_run_flow import Component
    from first_run_plan import Artifact

    bundle = manifest["custom_nodes"]["bundle"]
    artifact = Artifact("studio-custom-nodes", source, bundle["bytes"], bundle["sha256"],
                        bundle["bytes"], activation_bytes=bundle["bytes"])
    return Component(artifact, "runtime/packages/studio-custom-nodes.zip",
                     lambda archive, root: install_node_bundle(archive, root, manifest))
