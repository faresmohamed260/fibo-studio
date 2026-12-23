"""Activate the verified Windows Python package without a system install."""
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
from tempfile import NamedTemporaryFile
from zipfile import ZipFile

from first_run_flow import Component, _destination
from first_run_plan import Artifact
from first_run_transfer import verified

ARCHIVE_LIMIT = 128 << 20
ACTIVATION_LIMIT = 256 << 20
PYTHON_DEST = "runtime/python"
ENVIRONMENTS = ("runtime/studio-venv", "runtime/ai/.venv")
PIP_WHEEL = "Lib/ensurepip/_bundled/pip-24.3.1-py3-none-any.whl"
VENV_SETUP_TIMEOUT = 240


def _matches(file, bundle, entry):
    if not file.is_file() or file.stat().st_size != entry.file_size:
        return False
    with file.open("rb") as current, bundle.open(entry) as expected:
        while block := expected.read(1 << 16):
            if current.read(len(block)) != block:
                return False
        return not current.read(1)


def _replace(file, bundle, entry):
    file.parent.mkdir(parents=True, exist_ok=True)
    temp = None
    try:
        with NamedTemporaryFile(dir=file.parent, prefix=".fibo-python-", delete=False) as out:
            temp = Path(out.name)
            with bundle.open(entry) as source:
                shutil.copyfileobj(source, out, 1 << 16)
        os.replace(temp, file)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)


def _run(python, *args, timeout=45):
    try:
        subprocess.run([str(python), "-I", *args], check=True, timeout=timeout,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except (OSError, subprocess.SubprocessError) as exc:
        raise ValueError("Private Python could not start or configure its environment. Repair the Studio runtime and retry.") from exc


def _check(python, version, base, prefix):
    _run(python, "-c",
         "from pathlib import Path; import struct,sys; "
         "assert sys.version.split()[0]==sys.argv[1] and struct.calcsize('P')==8; "
         "assert Path(sys.base_prefix).resolve()==Path(sys.argv[2]).resolve(); "
         "assert Path(sys.prefix).resolve()==Path(sys.argv[3]).resolve()",
         version, str(base), str(prefix))


def _seed_pip(interpreter, wheel):
    # Run pip directly from the wheel verified inside the private Python
    # archive. No nested ensurepip child, pip config, network, or bytecode.
    _run(interpreter, "-c",
         "import runpy,sys; wheel=sys.argv[1]; sys.path.insert(0,wheel); "
         "sys.argv=['pip','--isolated','--disable-pip-version-check',"
         "'--no-cache-dir','install','--no-index','--no-deps','--no-compile',"
         "'--ignore-installed',wheel]; runpy.run_module('pip',run_name='__main__',alter_sys=True)",
         str(wheel), timeout=VENV_SETUP_TIMEOUT)
    _run(interpreter, "-m", "pip", "--version")


def _activate(archive, root, artifact, version):
    if os.name != "nt":
        raise ValueError("Private Studio Python requires Windows.")
    root = Path(root).resolve(strict=True)
    if not verified(archive, artifact):
        raise ValueError("Private Python package does not match the pinned release. Retry its download.")
    repaired = 0
    with ZipFile(archive) as bundle:
        files = {}
        seen = set()
        total = 0
        for entry in bundle.infolist():
            if not entry.filename.startswith("tools/") or entry.is_dir():
                continue
            name = entry.filename.removeprefix("tools/")
            mode = stat.S_IFMT(entry.external_attr >> 16)
            if (not name or
                    any(p in ("", ".", "..") for p in name.split("/")) or
                    name.casefold() in seen or entry.flag_bits & 1 or
                    mode not in (0, stat.S_IFREG)):
                raise ValueError("Unexpected private Python package contents.")
            seen.add(name.casefold())
            total += entry.file_size
            if total > ARCHIVE_LIMIT or len(files) >= 12000:
                raise ValueError("Private Python exceeds its expected installation size.")
            files[name] = entry
        if not {"python.exe", "python312.dll", "Lib/venv/__init__.py", PIP_WHEEL} <= files.keys():
            raise ValueError("Private Python package is incomplete.")
        for name in seen:
            parts = name.split("/")
            if any("/".join(parts[:i]) in seen for i in range(1, len(parts))):
                raise ValueError("Private Python package contains conflicting paths.")
        targets = {name: _destination(root, f"{PYTHON_DEST}/{name}", allow_display_names=True)
                   for name in files}
        for name, file in targets.items():
            if not _matches(file, bundle, files[name]):
                _replace(file, bundle, files[name])
                repaired += 1
    base = _destination(root, PYTHON_DEST)
    python = _destination(root, f"{PYTHON_DEST}/python.exe")
    _check(python, version, base, base)
    for relative in ENVIRONMENTS:
        environment = _destination(root, relative)
        interpreter = _destination(root, f"{relative}/Scripts/python.exe")
        if not environment.exists():
            environment.parent.mkdir(parents=True, exist_ok=True)
            environment.mkdir()
            try:
                _run(python, "-m", "venv", "--without-pip", str(environment), timeout=VENV_SETUP_TIMEOUT)
                _check(interpreter, version, base, environment)
                _seed_pip(interpreter, _destination(root, f"{PYTHON_DEST}/{PIP_WHEEL}"))
            except Exception:
                shutil.rmtree(environment)
                raise
        else:
            # Do not wipe an existing environment or its packages implicitly.
            _check(interpreter, version, base, environment)
            try:
                _run(interpreter, "-m", "pip", "--version")
            except ValueError:
                # Repair pip only after proving this venv belongs to our Python.
                _seed_pip(interpreter, _destination(root, f"{PYTHON_DEST}/{PIP_WHEEL}"))
    return repaired


def private_python_component(docs):
    pin = json.loads((Path(docs) / "first-run-runtime-sources.json").read_text(encoding="utf-8"))["python_private"]
    if pin["architecture"] != "amd64" or pin["version"] != "3.12.9":
        raise ValueError("Private Python is not qualified for this Windows release.")
    artifact = Artifact("private-python", pin["source"], pin["bytes"], pin["sha256"],
                        pin["bytes"], activation_bytes=ACTIVATION_LIMIT)
    return Component(artifact, "runtime/packages/private-python.nupkg",
                     lambda archive, root: _activate(archive, root, artifact, pin["version"]))
