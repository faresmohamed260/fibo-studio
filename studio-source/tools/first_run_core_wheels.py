"""Plan exact Studio dependency transfers and install them offline."""
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from first_run_flow import Component, _destination
from first_run_offline_wheels import install_offline
from first_run_plan import Artifact

WHEEL_DIR = "runtime/packages/studio-wheels"
# Conservative QA allowance for unpacked dependencies and pip scratch space.
INSTALL_RESERVE = 512 << 20


def load_core_wheels(docs):
    catalog = json.loads((Path(docs) / "windows-studio-core-wheels.json").read_text(encoding="utf-8"))
    wheels = catalog["wheels"]
    if catalog["schema_version"] != 1 or not wheels:
        raise ValueError("The approved Studio dependency catalog is missing.")
    items = []
    seen = set()
    for index, entry in enumerate(wheels):
        name = entry["filename"]
        source = urlsplit(entry["source"])
        if (not re.fullmatch(r"[A-Za-z0-9_.+-]+\.whl", name) or name.casefold() in seen or
                source.scheme != "https" or source.netloc != "files.pythonhosted.org" or
                not source.path.startswith("/packages/") or source.path.rsplit("/", 1)[-1] != name or
                source.query or source.fragment):
            raise ValueError("Unapproved Studio dependency source or filename.")
        seen.add(name.casefold())
        artifact = Artifact(f"studio-wheel-{index + 1}", entry["source"], entry["bytes"],
                            entry["sha256"], entry["bytes"],
                            activation_bytes=INSTALL_RESERVE if not index else 0)
        items.append(Component(artifact, f"{WHEEL_DIR}/{name}"))
    return tuple(items)


def activate_core_wheels(root, docs):
    """Run after approved transfer and private Python activation."""
    root = Path(root).resolve(strict=True)
    items = load_core_wheels(docs)
    for part in items:
        _destination(root, part.relative_destination)
    with TemporaryDirectory(prefix="fibo-core-wheels-") as scratch:
        checked = Path(scratch) / "core.sha256"
        checked.write_text("".join(
            f"{part.artifact.sha256}  {Path(part.relative_destination).name}\n"
            for part in items), encoding="ascii")
        install_offline(_destination(root, "runtime/studio-venv"), checked,
                        _destination(root, WHEEL_DIR))
