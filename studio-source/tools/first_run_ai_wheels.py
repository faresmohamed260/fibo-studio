"""Guarded Windows AI wheel transfers and offline activation."""
import json
from pathlib import Path
import re
from urllib.parse import quote, urlsplit

from first_run_flow import Component, _destination
from first_run_offline_wheels import install_offline
from first_run_plan import Artifact
from first_run_xgrammar_wheels import xgrammar_bundle

WHEEL_DIR = "runtime/packages/ai-wheels"
LOCK = "windows-ai-qa-wheel-hashes.sha256"
CATALOG = "windows-ai-wheel-sources.json"
# QA space estimate for expanding CUDA and the AI stack, not a hardware minimum.
INSTALL_RESERVE = 8 << 30
SCRATCH_RESERVE = 3 << 30
LOCAL_BUILDS = {"antlr4_python3_runtime", "iopath", "sam_2"}
CUDA_WHEELS = {"torch", "torchvision", "torchaudio"}


def _catalog(docs):
    docs = Path(docs)
    document = json.loads((docs / CATALOG).read_text(encoding="utf-8"))
    if document.get("schema_version") != 1:
        raise ValueError("Unsupported Windows AI wheel catalog.")
    locked = {}
    for line in (docs / LOCK).read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        entry = re.fullmatch(r"([a-f0-9]{64})  ([A-Za-z0-9_.+-]+\.whl)", line)
        if not entry:
            raise ValueError("Invalid pinned AI wheel list.")
        digest, filename = entry.groups()
        if filename in locked:
            raise ValueError("Duplicate pinned AI wheel.")
        locked[filename] = digest
    rows = document["wheels"]
    if len(rows) != 99 or {r["filename"]: r["sha256"] for r in rows} != locked:
        raise ValueError("AI wheel catalog does not match the verified Windows lock.")
    return rows


def load_ai_wheels(docs):
    """Return upstream transfers; locally built wheels must still be accounted for."""
    items = []
    local = set()
    for row in _catalog(docs):
        name = row["filename"]
        project = name.split("-", 1)[0]
        if project in LOCAL_BUILDS:
            if row["delivery"] != "preserved-build-required" or "source" in row:
                raise ValueError("Unexpected delivery for a locally built AI wheel.")
            local.add(project)
            continue
        if row["delivery"] != "pinned-upstream":
            raise ValueError("Unapproved AI wheel delivery.")
        source = urlsplit(row["source"])
        pypi = (source.netloc == "files.pythonhosted.org" and
                source.path.startswith("/packages/") and source.path.rsplit("/", 1)[-1] == name)
        cuda = (source.netloc == "download.pytorch.org" and
                source.path == "/whl/cu130/" + quote(name, safe="-_."))
        if (source.scheme != "https" or source.query or source.fragment or
                not (cuda if project in CUDA_WHEELS else pypi)):
            raise ValueError("Unapproved AI wheel source.")
        wheels_before = len(items)
        artifact = Artifact(f"ai-wheel-{wheels_before + 1}", row["source"], row["bytes"],
                            row["sha256"], row["bytes"],
                            scratch_bytes=SCRATCH_RESERVE if not wheels_before else 0,
                            activation_bytes=INSTALL_RESERVE if not wheels_before else 0)
        items.append(Component(artifact, f"{WHEEL_DIR}/{name}"))
    if local != LOCAL_BUILDS or len(items) != 96:
        raise ValueError("Incomplete AI dependency delivery.")
    return tuple(items)


def activate_ai_wheels(root, docs):
    """Install all 99 wheels, including the three verified local build outputs."""
    root = Path(root).resolve(strict=True)
    for row in _catalog(docs):
        _destination(root, f"{WHEEL_DIR}/{row['filename']}")
    extra_lock, extra_wheelhouse, _ = xgrammar_bundle(docs)
    install_offline(_destination(root, "runtime/ai/.venv"),
                    Path(docs) / LOCK, _destination(root, WHEEL_DIR),
                    supplemental=((extra_lock, extra_wheelhouse),))
