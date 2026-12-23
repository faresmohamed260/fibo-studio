"""Run one guided setup attempt, preserving approval and single ownership."""
from contextlib import contextmanager
import os
from pathlib import Path

from first_run_flow import _destination
from first_run_release_setup import run_release_setup


class SetupBusy(RuntimeError):
    pass


@contextmanager
def setup_lock(install_root):
    """An OS lock auto-releases after a crash; never delete a live lock file."""
    root = Path(install_root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    lock = _destination(root, ".fibo-setup.lock")
    with lock.open("a+b", buffering=0) as stream:
        stream.seek(0)
        if os.name == "nt":
            import msvcrt
            lock_now = lambda: msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            unlock = lambda: msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl
            lock_now = lambda: fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            unlock = lambda: fcntl.flock(stream.fileno(), fcntl.LOCK_UN)
        try:
            lock_now()
        except OSError as exc:
            raise SetupBusy("Close Studio or wait for the other setup or repair to finish, then retry.") from exc
        try:
            yield
        finally:
            stream.seek(0)
            unlock()


def guided_setup(*, docs, node_bundle, bundled_app, snapshot, profile, probes, confirm,
                 operation="install", use_packaged_sources=False, lan=None):
    """Compute a proposal; apply only the exact approved plan under a lock.

    snapshot returns fresh Hardware and Places observations. Confirmation is
    owned by the UI; it must show the exact total and per-drive requirements.
    """
    if operation not in {"install", "resume", "repair"}:
        raise ValueError("Choose Install, Resume, or Repair.")
    hardware, places = snapshot()
    params = dict(docs=docs, node_bundle=node_bundle, bundled_app=bundled_app,
                  profile=profile, probes=probes)
    if use_packaged_sources:
        params.update(use_packaged_sources=True, lan=lan)
    proposal = run_release_setup(**params, hardware=hardware, places=places, operation="preflight")
    if proposal["status"] != "approval_required":
        return proposal
    if confirm(proposal) is not True:
        return {**proposal, "status": "declined"}
    original_root = Path(places.install_root).resolve()
    try:
        with setup_lock(original_root):
            latest_hardware, latest_places = snapshot()
            if Path(latest_places.install_root).resolve() != original_root:
                return {**proposal, "status": "approval_required", "issues": [
                    {"component": "install_folder", "repair": "The install folder changed. Review the updated plan."}]}
            return run_release_setup(**params, hardware=latest_hardware, places=latest_places,
                                     operation=operation, approved_id=proposal["approval_id"])
    except SetupBusy as exc:
        return {**proposal, "status": "busy", "issues": [
            {"component": "setup_lock", "repair": str(exc)}]}
