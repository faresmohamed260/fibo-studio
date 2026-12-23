"""Build three pinned pure-Python wheels from approved local source inputs."""
from hashlib import file_digest
import json
from pathlib import Path
import os
import re
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from first_run_ai_wheels import _catalog, LOCAL_BUILDS, WHEEL_DIR
from first_run_flow import Component, _destination
from first_run_plan import Artifact
from first_run_transfer import activate_verified, verified

BUILD_INPUTS = "runtime/packages/ai-build-inputs"
INPUTS = {"setuptools", *LOCAL_BUILDS}
MAX_OUT = 32 << 20


def _inputs(docs):
    rows = json.loads((Path(docs) / "windows-ai-build-inputs.json").read_text(encoding="utf-8"))
    if rows["schema_version"] != 1 or {r["id"] for r in rows["inputs"]} != INPUTS or len(rows["inputs"]) != 4:
        raise ValueError("Incomplete AI build input list.")
    for row in rows["inputs"]:
        name = row["filename"]
        url = urlsplit(row["source"])
        if (not re.fullmatch(r"[A-Za-z0-9_.+-]+\.(whl|tar\.gz)", name) or
                url.scheme != "https" or url.query or url.fragment):
            raise ValueError("Unapproved AI build input.")
        if row["id"] == "sam_2":
            if row["source"] != "https://github.com/faresmohamed260/fibo-studio-runtime-mirror/releases/download/sam2-runtime-source-1/sam2-runtime-source.tar.gz":
                raise ValueError("Unapproved SAM 2 source.")
        elif url.netloc != "files.pythonhosted.org" or url.path.rsplit("/", 1)[-1] != name:
            raise ValueError("Unapproved build package source.")
        artifact = Artifact(f"ai-build-{row['id']}", row["source"], row["bytes"], row["sha256"], row["bytes"],
                            scratch_bytes=(384 << 20) if row["id"] == "setuptools" else 0)
        yield row["id"], Component(artifact, f"{BUILD_INPUTS}/{name}")


def load_build_inputs(docs):
    return tuple(component for _, component in _inputs(docs))


def _run(python, *args, env=None):
    try:
        subprocess.run([str(python), "-I", *map(str, args)], check=True, timeout=120, env=env)
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError("A pinned AI package could not be built offline. Repair the Python runtime and retry setup.") from exc


def build_local_wheels(root, docs):
    root = Path(root).resolve(strict=True)
    rows = [row for row in _catalog(docs) if row["filename"].split("-", 1)[0] in LOCAL_BUILDS]
    work = {}
    for row in rows:
        target = _destination(root, f"{WHEEL_DIR}/{row['filename']}")
        if target.is_file() and target.stat().st_size <= MAX_OUT:
            with target.open("rb") as reader:
                if file_digest(reader, "sha256").hexdigest() == row["sha256"]:
                    continue
        work[row["filename"].split("-", 1)[0]] = (row, target)
    if not work:
        return 0
    inputs = {}
    for name, component in _inputs(docs):
        source = _destination(root, component.relative_destination)
        if not verified(source, component.artifact):
            raise ValueError(f"A verified build input is missing: {name}. Run Repair.")
        inputs[name] = source
    python = _destination(root, "runtime/python/python.exe")
    tmp = _destination(root, "runtime/packages")
    env = {**os.environ, "SOURCE_DATE_EPOCH": "1735689600", "SAM2_BUILD_CUDA": "0"}
    with TemporaryDirectory(dir=tmp, prefix=".fibo-ai-build-") as scratch:
        stage = Path(scratch)
        venv = stage / "build"
        _run(python, "-m", "venv", venv, env=env)
        builder = venv / "Scripts/python.exe"
        prefix = ("-m", "pip", "--isolated", "--disable-pip-version-check", "--no-cache-dir")
        _run(builder, *prefix, "install", "--no-index", "--no-deps", inputs["setuptools"], env=env)
        out = stage / "wheels"
        out.mkdir()
        for project, (row, target) in work.items():
            _run(builder, *prefix, "wheel", "--no-index", "--no-build-isolation", "--no-deps",
                 "--wheel-dir", out, inputs[project], env=env)
            wheel = out / row["filename"]
            if not wheel.is_file() or not (0 < wheel.stat().st_size <= MAX_OUT):
                raise ValueError(f"Build did not produce the expected AI package: {project}.")
            size = wheel.stat().st_size
            artifact = Artifact(f"built-{project}", "", size, row["sha256"], size)
            if not verified(wheel, artifact):
                raise ValueError(f"The offline build of {project} did not reproduce the approved wheel.")
            target.parent.mkdir(parents=True, exist_ok=True)
            activate_verified(wheel, target, artifact)
    return len(work)
