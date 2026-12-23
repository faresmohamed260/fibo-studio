"""Compose runtime and AI files for the installer-owned Studio release."""
from dataclasses import replace
from hashlib import file_digest
import json
from pathlib import Path
import stat

from first_run_ai_data import load_ai_data_components
from first_run_flow import setup_flow
from first_run_managed_finalize import managed_layout_finalizer
from first_run_node_install import install_node_bundle
from first_run_source_policy import setup_sources
from first_run_runtime_bundle import activate_runtime_dependencies, runtime_components


def release_components(docs, bundled_app=None):
    """Every downloaded file must be in the preflight approval plan."""
    local_app = () if bundled_app is None else (bundled_app,)
    if bundled_app is not None and (bundled_app.artifact.id != "studio-app-bundle" or
                                    not bundled_app.artifact.bundled):
        raise ValueError("Expected the verified app package included with setup.")
    return (*local_app, *runtime_components(docs), *load_ai_data_components(docs))


def release_finalizer(docs, node_bundle):
    """Activate dependencies and bundled nodes before marking the layout."""
    docs = Path(docs)
    node_bundle = Path(node_bundle)
    support = json.loads((docs / "first-run-ai-support-manifest.json").read_text(encoding="utf-8"))
    activate_layout = managed_layout_finalizer(docs)
    pin = support["custom_nodes"]["bundle"]
    info = node_bundle.lstat()
    if (not stat.S_ISREG(info.st_mode) or
            getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0) or
            info.st_size != pin["bytes"]):
        raise ValueError("The installer is missing its verified ComfyUI support bundle.")
    with node_bundle.open("rb") as bundled:
        if file_digest(bundled, "sha256").hexdigest() != pin["sha256"]:
            raise ValueError("The installer support bundle failed verification. Replace the installer.")

    def finalize(root, components):
        install_node_bundle(node_bundle, root, support)
        activate_runtime_dependencies(root, docs, components)
        activate_layout(root, components)
    return finalize


def run_release_setup(*, docs, node_bundle, hardware, profile, places, probes, operation,
                      approved_id=None, bundled_app=None, use_packaged_sources=False, lan=None):
    """The caller must own the application bundle, install lock, and probes."""
    originals = release_components(docs, bundled_app)
    activate = release_finalizer(docs, node_bundle)
    components, transport = (setup_sources(docs, originals, lan) if use_packaged_sources
                             else (originals, None))
    if lan is not None and not use_packaged_sources:
        raise ValueError("LAN mode requires the packaged source policy.")

    def finalize(root, transferred):
        if tuple(transferred) != components:
            raise ValueError("Runtime layout differs from the approved download plan.")
        # The local activation functions validate the original manifest and
        # installed bytes. Transport URLs have no role in runtime activation.
        return activate(root, originals)

    return setup_flow(components=components, hardware=hardware,
                      profile=profile, places=places, probes=probes,
                      operation=operation, approved_id=approved_id,
                      finalize=finalize, open_response=transport)
