"""Compose private Python, ComfyUI, and both verified dependency sets."""
import json
from pathlib import Path

from first_run_ai_build import build_local_wheels, load_build_inputs
from first_run_ai_wheels import activate_ai_wheels, load_ai_wheels
from first_run_comfy_install import comfy_source_component
from first_run_core_wheels import activate_core_wheels, load_core_wheels
from first_run_python_install import private_python_component


def runtime_components(docs):
    """Ordered activation; Python must precede dependency builds."""
    docs = Path(docs)
    pins = json.loads((docs / "first-run-runtime-sources.json").read_text(encoding="utf-8"))
    return (private_python_component(docs), comfy_source_component(pins["comfyui"]),
            *load_core_wheels(docs), *load_ai_wheels(docs), *load_build_inputs(docs))


def activate_runtime_dependencies(root, docs, components):
    """Use only the reviewed inputs. Invoke before marking the install ready."""
    actual = {component.artifact.id: (component.artifact, component.relative_destination)
              for component in components}
    for expected in runtime_components(docs):
        if actual.get(expected.artifact.id) != (expected.artifact, expected.relative_destination):
            raise ValueError(f"Missing or unapproved runtime input: {expected.artifact.id}")
    activate_core_wheels(root, docs)
    build_local_wheels(root, docs)
    activate_ai_wheels(root, docs)
