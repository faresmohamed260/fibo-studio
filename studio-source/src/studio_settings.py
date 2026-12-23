"""Persistent non-secret preferences shared by this Studio host."""
import json
import os
from pathlib import Path
import tempfile

from paths import CONFIG

SETTINGS_PATH = CONFIG / "studio-settings.json"

def _load(path):
    try:
        value = json.loads(path.read_text(encoding="utf-8-sig"))
    except FileNotFoundError:
        return {}
    if not isinstance(value, dict):
        raise ValueError("Studio settings must be an object.")
    return value

def read_setting(name, *, path=SETTINGS_PATH, default=None):
    try:
        return _load(Path(path)).get(name, default)
    except (OSError, ValueError):
        return default

def write_setting(name, value, *, path=SETTINGS_PATH):
    target = Path(path)
    settings = _load(target)
    settings[name] = value
    fd, pending = tempfile.mkstemp(prefix=".studio-settings-", dir=target.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            json.dump(settings, handle, indent=2, sort_keys=True)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(pending, target)
    finally:
        Path(pending).unlink(missing_ok=True)
