"""Build and activate the pinned Studio application without personal data."""
from hashlib import file_digest, sha256
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
from tempfile import NamedTemporaryFile
from zipfile import ZIP_STORED, ZipFile, ZipInfo

from first_run_flow import Component, _destination
from first_run_plan import Artifact
from first_run_transfer import verified

PACKAGE_PATH = "runtime/packages/studio-app.zip"
ARCHIVE_LIMIT = 192 << 20
FILE_LIMIT = 32 << 20
ROOT_FILES = {"studio.py", "requirements-studio.lock", "docs/setup-custom-nodes.zip"}
APP_LAUNCHER = "FIBO Studio.exe"
DOCS = {
    "first-run-ai-support-manifest.json", "first-run-model-manifest.json",
    "first-run-runtime-sources.json", "windows-studio-core-wheels.json",
    "windows-ai-wheel-sources.json", "windows-ai-build-inputs.json",
    "windows-ai-qa-wheel-hashes.sha256",
}
VGL_PREFIX = "runtime/vgl_vendor/"
VGL_PACKAGES = {"bria_vgl", "boltons", "bria_vgl-0.10.2.dist-info", "boltons-26.2.0.dist-info"}
VGL_REQUIRED = {VGL_PREFIX + "manifest.json"} | {VGL_PREFIX + name for name in (
    "bria_vgl/__init__.py", "bria_vgl/payload.py", "bria_vgl/dialects/thales/__init__.py",
    "boltons/__init__.py", "boltons/iterutils.py", "bria_vgl-0.10.2.dist-info/METADATA",
    "boltons-26.2.0.dist-info/METADATA", "bria_vgl-0.10.2.dist-info/licenses/LICENSE",
    "boltons-26.2.0.dist-info/licenses/LICENSE",
)}
REQUIRED = ROOT_FILES | VGL_REQUIRED | {"web/studio.html", "tools/studio_runtime.py",
                         "tools/first_run_release_setup.py", "src/studio_app.py"} | {"docs/" + p for p in DOCS}


def _allowed(name):
    p = PurePosixPath(name)
    if p.is_absolute() or p.as_posix() != name or any(part in ("..", ".") for part in p.parts):
        return False
    if name in ROOT_FILES or name == APP_LAUNCHER:
        return True
    if name == VGL_PREFIX + "manifest.json":
        return True
    if name.startswith(VGL_PREFIX):
        parts = p.parts[2:]
        if len(parts) < 2 or parts[0] not in VGL_PACKAGES:
            return False
        if parts[0].endswith(".dist-info"):
            return parts[1:] in (("METADATA",), ("licenses", "LICENSE"))
        return (p.suffix in {".py", ".json", ".txt", ".typed"} and
                all(re.fullmatch(r"[A-Za-z0-9_.-]+", part) and not part.startswith(".")
                    for part in parts))
    if len(p.parts) == 2 and p.parts[0] == "docs":
        return p.name in DOCS
    if len(p.parts) == 2 and p.parts[0] == "tools":
        return p.name == "studio_runtime.py" or re.fullmatch(r"first_run_[a-z0-9_]+\.py", p.name) is not None
    if p.parts and p.parts[0] == "src":
        return p.suffix == ".py" and all(re.fullmatch(r"[A-Za-z0-9_.-]+", bit) for bit in p.parts)
    return (p.parts and p.parts[0] == "web" and
            p.suffix in {".html", ".mjs", ".css", ".jpg", ".jpeg", ".png", ".svg", ".json", ".webp", ".woff2"}
            and all(re.fullmatch(r"[A-Za-z0-9_.-]+", bit) and not bit.startswith(".") for bit in p.parts))


def _check_files(names):
    names = set(names)
    if not REQUIRED <= names or not any(re.fullmatch(r"web/studio-app\.[a-f0-9]{16,64}\.mjs", p) for p in names):
        raise ValueError("Studio bundle misses required application files.")


def _vgl_vendor_files(checkout):
    from first_run_flow import _destination
    vendor = checkout / "vendor" / "vgl"
    pins = json.loads((vendor / "manifest.json").read_text(encoding="utf-8"))
    if not isinstance(pins, dict) or not 0 < len(pins) <= 100:
        raise ValueError("Unexpected Studio VGL vendor inventory.")
    files = {}
    for relative, pin in pins.items():
        name = VGL_PREFIX + relative
        if not _allowed(name) or not re.fullmatch(r"[a-f0-9]{64}", pin):
            raise ValueError("Unapproved Studio VGL vendor input.")
        source = _destination(vendor, relative)
        if not source.is_file() or not (int(source.suffix != ".typed") <= source.stat().st_size <= 1 << 20):
            raise ValueError(f"Missing or oversized Studio VGL input: {relative}")
        if sha256(source.read_bytes()).hexdigest() != pin:
            raise ValueError(f"Studio VGL input failed verification: {relative}")
        files[name] = source
    files[VGL_PREFIX + "manifest.json"] = vendor / "manifest.json"
    if not VGL_REQUIRED <= files.keys():
        raise ValueError("Studio VGL vendor input is incomplete.")
    return files


def build_app_bundle(output, checkout, web, nodes, *, launcher=None):
    """Build from the reviewed source and compiled web tree, not a live install."""
    checkout, web = Path(checkout), Path(web)
    files = {name: checkout / name for name in ("studio.py", "requirements-studio.lock")}
    files["docs/setup-custom-nodes.zip"] = Path(nodes)
    files.update(_vgl_vendor_files(checkout))
    if launcher is not None:
        files[APP_LAUNCHER] = Path(launcher)
    files.update({f"docs/{name}": checkout / "docs" / name for name in DOCS})
    files.update({f"src/{p.relative_to(checkout / 'src').as_posix()}": p
                  for p in (checkout / "src").rglob("*.py")})
    files.update({f"tools/{p.name}": p for p in (checkout / "tools").glob("first_run_*.py")})
    files["tools/studio_runtime.py"] = checkout / "tools/studio_runtime.py"
    files.update({f"web/{p.relative_to(web).as_posix()}": p for p in web.rglob("*")
                  if p.is_file() and _allowed(f"web/{p.relative_to(web).as_posix()}")})
    _check_files(files)
    total = 0
    for name, path in files.items():
        info = path.lstat()
        total += info.st_size
        if (not _allowed(name) or not stat.S_ISREG(info.st_mode) or
                getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0) or
                not 0 <= info.st_size <= FILE_LIMIT or total > ARCHIVE_LIMIT):
            raise ValueError(f"Unapproved Studio package file: {name}")
    with ZipFile(output, "x", ZIP_STORED) as archive:
        for name, path in sorted(files.items()):
            entry = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            with path.open("rb") as source, archive.open(entry, "w") as target:
                shutil.copyfileobj(source, target, 1 << 16)


def _same(path, archive, entry):
    if not path.is_file() or path.stat().st_size != entry.file_size:
        return False
    with path.open("rb") as existing, archive.open(entry) as expected:
        return file_digest(existing, "sha256").digest() == file_digest(expected, "sha256").digest()


def activate_app_bundle(archive_path, root, artifact):
    """Replace only files in the exact approved app bundle, never data/settings."""
    root = Path(root).resolve(strict=True)
    if not verified(archive_path, artifact):
        raise ValueError("Studio app package did not match the approved release.")
    with ZipFile(archive_path) as archive:
        targets, names = {}, set()
        total = 0
        for entry in archive.infolist():
            name = entry.filename
            total += entry.file_size
            if (not _allowed(name) or entry.is_dir() or entry.flag_bits & 1 or
                    entry.compress_type != ZIP_STORED or stat.S_IFMT(entry.external_attr >> 16) != stat.S_IFREG or
                    name.casefold() in names or not 0 <= entry.file_size <= FILE_LIMIT or total > ARCHIVE_LIMIT):
                raise ValueError("Unexpected file in the approved Studio package.")
            names.add(name.casefold())
            targets[_destination(root, name, allow_display_names=name == APP_LAUNCHER)] = entry
        _check_files(entry.filename for entry in targets.values())
        changed = 0
        for path, entry in targets.items():
            if _same(path, archive, entry):
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            temp = None
            try:
                with NamedTemporaryFile(dir=path.parent, prefix=".fibo-app-", delete=False) as out:
                    temp = Path(out.name)
                    with archive.open(entry) as source:
                        shutil.copyfileobj(source, out, 1 << 16)
                os.replace(temp, path)
                changed += 1
            finally:
                if temp is not None:
                    temp.unlink(missing_ok=True)
        return changed


def app_bundle_component(pin):
    artifact = Artifact("studio-app-bundle", pin["source"], pin["bytes"], pin["sha256"], pin["bytes"],
                        activation_bytes=ARCHIVE_LIMIT)
    return Component(artifact, PACKAGE_PATH, lambda archive, root: activate_app_bundle(archive, root, artifact))

def bundled_app_component(package, size, digest):
    """A verified local package is part of approval, but never downloaded."""
    artifact = Artifact("studio-app-bundle", "bundle:studio-app-bundle", size, digest, size,
                        activation_bytes=ARCHIVE_LIMIT, bundled=True)
    return Component(artifact, PACKAGE_PATH, lambda archive, root: activate_app_bundle(archive, root, artifact),
                     bundled_source=Path(package))
