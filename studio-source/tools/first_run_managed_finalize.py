"""Write installer-owned readiness records before starting a managed Studio.

The setup flow calls the finalizer only after approved component bytes were
verified and activated. It does not run the editor or certify GPU readiness.
"""
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile

from first_run_ai_data import load_ai_data_components
from first_run_flow import _destination

UPSCALE_ROOT = "runtime/ai/models/diffusers/Kandinsky-ImageSR-2.0-GGUF/"
REQUIRED_RUNTIME_FILES = (
    "runtime/ai/ComfyUI/main.py",
    "runtime/ai/.venv/Scripts/python.exe",
    "runtime/comfy/custom_nodes/kandinsky-imagesr/__init__.py",
    "runtime/comfy/custom_nodes/fibo_vgl/__init__.py",
    "runtime/comfy/custom_nodes/fibo_vgl/schema_constraint.py",
)


def _write(path, content):
    if path.is_file() and path.read_bytes() == content:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    temp_name = None
    try:
        with NamedTemporaryFile(dir=path.parent, prefix=".fibo-finalize-", delete=False) as temp:
            temp_name = Path(temp.name)
            temp.write(content)
        os.replace(temp_name, path)
    finally:
        if temp_name is not None:
            temp_name.unlink(missing_ok=True)


def managed_layout_finalizer(docs):
    expected = load_ai_data_components(docs)
    def finalize(root, components):
        # Match setup_flow's canonical root, including Windows 8.3 temp aliases.
        root = Path(root).resolve(strict=True)
        supplied = {c.artifact.id: c for c in components}
        for component in expected:
            if supplied.get(component.artifact.id) != component:
                raise ValueError(f"Missing or unapproved component: {component.artifact.id}")
            file = _destination(root, component.relative_destination)
            if not file.is_file() or file.stat().st_size != component.artifact.bytes:
                raise ValueError(f"Setup file is missing or incomplete: {component.artifact.id}")
        for relative in REQUIRED_RUNTIME_FILES:
            # The fixed .venv directory is managed by the installer.
            file = _destination(root, relative)
            if not file.is_file() or not file.stat().st_size:
                raise ValueError("The pinned AI Python, worker or a required node was not activated.")
        entries = {
            component.relative_destination.removeprefix(UPSCALE_ROOT): component.artifact.sha256
            for component in expected if component.relative_destination.startswith(UPSCALE_ROOT)
        }
        if len(entries) != 5:
            raise ValueError("The verified Upscale model inventory is incomplete.")
        _write(_destination(root, UPSCALE_ROOT + "verified-sha256.json"),
               (json.dumps(entries, sort_keys=True, indent=2) + "\n").encode("ascii"))
        _write(_destination(root, "runtime/managed-install"), b"fibo-managed-v1\n")
    return finalize
