"""Shared first-run setup flow, independent of the UI and probe transports."""
from dataclasses import dataclass
from pathlib import Path, PurePosixPath, PureWindowsPath
import re
import stat
from typing import Callable

from first_run_plan import Artifact, make_plan
from first_run_progress import PauseSetup, check_pause, report
from first_run_transfer import TransferError, acquire, activate_verified, verified

REQUIRED_CAPABILITIES = (
    "generate", "edit", "outpaint", "local_prompt", "remove_background", "upscale", "smart_selection",
)


@dataclass(frozen=True)
class Component:
    artifact: Artifact
    relative_destination: str
    activate: Callable[[Path, Path], None] | None = None
    bundled_source: Path | None = None


@dataclass(frozen=True)
class Probes:
    editor: Callable[[], dict]
    capabilities: Callable[[], dict]
    gpu_edit: Callable[[], dict]
    dependencies: Callable[[], dict] | None = None


def _destination(root, relative, *, allow_display_names=False):
    valid = r"[\w.+ ()&-]+" if allow_display_names else r"[\w.+-]+"
    name = PurePosixPath(relative)
    if (not name.parts or name.is_absolute() or "\\" in relative or
            any(p in (".", "..") or not re.fullmatch(valid, p) or
                p.endswith(" ") or
                p.endswith(".") or PureWindowsPath(p).is_reserved() for p in name.parts)):
        raise ValueError("Invalid release component destination.")
    # The install root is resolved by the installer, never a user-data directory.
    # Do not enter redirecting symlinks, junctions or other Windows reparse points.
    current = root
    for part in name.parts:
        current = current / part
        try:
            info = current.lstat()
        except FileNotFoundError:
            continue
        if current.is_symlink() or getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0):
            raise ValueError("A release path redirects outside the installer-managed layout.")
    if not current.resolve().is_relative_to(root):
        raise ValueError("Component path escapes the installer-managed root.")
    return current


def _issue(component, repair):
    return {"component": component, "repair": repair}


def _checks(probes, evidence=None):
    evidence = {} if evidence is None else evidence
    if probes.dependencies is not None:
        try:
            dependency = probes.dependencies()
        except Exception as failure:
            dependency = {"complete": False, "failure_code": "dependency_probe_exception",
                          "error_type": type(failure).__name__}
        evidence["runtime_dependencies"] = dependency if isinstance(dependency, dict) else {"complete": False}
        if not isinstance(dependency, dict) or dependency.get("complete") is not True:
            return [_issue("runtime_dependencies", "The managed dependency inventory or import check failed. Run Repair.")]
    try:
        editor = probes.editor()
    except Exception as failure:
        evidence["editor"] = {"failure_code": "editor_probe_exception", "error_type": type(failure).__name__}
        return [_issue("editor_smoke", "Studio could not verify saving, reopening, and exporting. Check the editor and retry.")]
    evidence["editor"] = {key: isinstance(editor, dict) and editor.get(key) is True for key in ("save","reopen","export")}
    if not isinstance(editor, dict) or any(editor.get(key) is not True for key in ("save", "reopen", "export")):
        return [_issue("editor_smoke", "Verify that Studio can save, reopen, and export a test project, then retry.")]
    try:
        capabilities = probes.capabilities()
    except Exception as failure:
        evidence["capabilities"] = {"failure_code": "readiness_probe_exception", "error_type": type(failure).__name__}
        return [_issue("ai_worker", "Start the pinned AI worker and retry its readiness check.")]
    if not isinstance(capabilities, dict):
        return [_issue("ai_worker", "Start the pinned AI worker and retry its readiness check.")]
    evidence["capabilities"] = {
        tool: {"ready": isinstance(capabilities.get(tool), dict) and capabilities[tool].get("ready") is True}
        for tool in REQUIRED_CAPABILITIES}
    issues = []
    for tool in REQUIRED_CAPABILITIES:
        item = capabilities.get(tool, {})
        if not isinstance(item, dict) or item.get("ready") is not True:
            repair = item.get("repair") if isinstance(item, dict) else None
            repair = repair if isinstance(repair, str) and repair.strip() else "Check its worker, model, and configuration, then retry."
            issues.append(_issue(tool, repair))
    if issues:
        return issues
    try:
        job = probes.gpu_edit()
    except Exception as failure:
        job = {"complete":False, "image_valid":False, "failure_code":"gpu_probe_exception",
               "error_type":type(failure).__name__}
    evidence["gpu_job"] = job if isinstance(job, dict) else {"complete":False,"image_valid":False}
    if not isinstance(job, dict) or job.get("complete") is not True or job.get("image_valid") is not True:
        return [_issue("gpu_job", "The Studio GPU edit did not produce a valid image. Check the worker and retry.")]
    return []


def setup_flow(*, components, hardware, profile, places, probes, operation, approved_id=None,
               open_response=None, max_attempts=1, finalize=None):
    """Run a preflight or one serialized, installer-owned setup attempt.

    A UI must show the returned preflight plan and supply its approval ID only
    after explicit consent. Re-invocation rechecks installed and cached files.
    Probes must observe real Studio operations; they are only mocked in QA.
    """
    if operation not in ("preflight", "install", "resume", "repair"):
        raise ValueError("Unknown setup operation.")
    if type(max_attempts) is not int or not (1 <= max_attempts <= 3):
        raise ValueError("Invalid retry limit.")
    install_root = Path(places.install_root).resolve()
    cache_root = Path(places.staging_root).resolve()
    if (install_root == cache_root or install_root.is_relative_to(cache_root) or
            cache_root.is_relative_to(install_root)):
        raise ValueError("Use separate installer-managed staging and install directories.")
    items = tuple(components)
    targets = {c.artifact.id: _destination(install_root, c.relative_destination) for c in items}
    if len(targets) != len(items) or len({str(p).casefold() for p in targets.values()}) != len(items):
        raise ValueError("Duplicate release component identity or destination.")
    installed = {}
    cached = {}
    for c in items:
        a = c.artifact
        # Validate before constructing a cache path from a manifest field.
        if not re.fullmatch(r"[a-f0-9]{64}", a.sha256):
            raise ValueError("Malformed release hash.")
        if a.bundled != (c.bundled_source is not None):
            raise ValueError(f"{a.id}: the installer bundle declaration is incomplete.")
        if a.bundled and not verified(c.bundled_source, a):
            raise ValueError(f"{a.id}: the included installer package failed verification. Replace the installer.")
        if verified(targets[a.id], a):
            installed[a.id] = a.sha256
        elif verified(cache_root / a.sha256, a):
            cached[a.id] = a.sha256
    p = make_plan((c.artifact for c in items), hardware, profile, places,
                  installed_verified=installed, cache_verified=cached,
                  approved_id=approved_id if operation != "preflight" else None)
    result = {"status": p.status, "approval_id": p.approval_id, "download_bytes": p.download_bytes,
              "peak_bytes_by_drive": p.peak_bytes_by_volume,
              "issues": [_issue(component, repair) for component, repair in p.issues]}
    if p.warnings:
        result["warnings"] = list(p.warnings)
    if p.status != "approved":
        return result
    result["stages"] = {"preflight":"passed", "transfer":"incomplete", "activation":"not_run",
                        "verification":"not_run"}
    # Finish every approved transfer before package activation or startup.
    pending = [c for c in items if c.artifact.id not in installed]
    for index, c in enumerate(pending, start=1):
        a = c.artifact
        report("download", index, len(pending), 0, 0 if a.bundled else a.bytes)
        for attempt in range(max_attempts):
            try:
                check_pause()
                stored = c.bundled_source if a.bundled else acquire(p, a, cache_root, open_response=open_response)
                activate_verified(stored, targets[a.id], a)
                break
            except PauseSetup:
                return {**result, "status": "incomplete", "issues": [
                    _issue("paused", "Setup paused. Run Resume to continue without repeating verified downloads.")]}
            except TransferError as exc:
                if attempt + 1 == max_attempts:
                    return {**result, "status": "incomplete", "issues": [_issue(exc.component, exc.repair)]}
            except OSError:
                return {**result, "status": "incomplete", "issues": [
                    _issue(a.id, "Check that the setup directories are writable and have free space, then retry.")]}
    result["stages"]["transfer"] = "passed"
    result["stages"]["activation"] = "incomplete"
    report("install")
    try:
        check_pause()
    except PauseSetup:
        return {**result, "status": "incomplete", "issues": [
            _issue("paused", "Setup paused. Run Resume to continue without repeating verified downloads.")]}
    # Run even for a previously installed archive: Repair can fix extracted
    # files without transferring a healthy package again.
    for c in items:
        if c.activate is None:
            continue
        a = c.artifact
        try:
            target = _destination(install_root, c.relative_destination)
            if not verified(target, a):
                raise ValueError("Package no longer matches its approved fingerprint")
            c.activate(target, install_root)
        except (OSError, ValueError, TransferError) as failure:
            result["failure"]={"phase":"activation","component":a.id,
                               "error_type":type(failure).__name__,
                               "failure_code":getattr(failure,"failure_code","component_activation_failed")}
            return {**result, "status": "incomplete", "issues": [
                _issue(a.id, "Could not install the verified package. Check the setup folder and run Repair.")]}
    if finalize is not None:
        try:
            finalize(install_root, items)
        except (OSError, ValueError, TransferError) as failure:
            result["failure"]={"phase":"activation","component":"runtime_layout",
                               "error_type":type(failure).__name__,
                               "failure_code":getattr(failure,"failure_code","runtime_activation_failed")}
            return {**result, "status": "incomplete", "issues": [
                _issue("runtime_layout", "Could not finalize the verified runtime. Check the setup folder and run Repair.")]}
    result["stages"]["activation"] = "passed"
    report("verify")
    result["verification"] = {}
    issues = _checks(probes,result["verification"])
    result["stages"]["verification"] = "failed" if issues else "passed"
    return {**result, "status": "incomplete" if issues else "complete", "issues": issues}
