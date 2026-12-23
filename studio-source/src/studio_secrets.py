
"""Server-side FIBO secrets. No interpolation, environment export, or browser access."""
import json
import os
import tempfile
import re
from pathlib import Path

from paths import PRIVATE

ENV_FILE = PRIVATE / ".env"
GEMINI_API_KEY = "GEMINI_API_KEY"
_NAME = re.compile(r"[A-Z_][A-Z0-9_]*\Z")

def read_secret(name, path=None):
    """Read one single-line value from the private dotenv file. Fail closed."""
    if not _NAME.fullmatch(name):
        return ""
    try:
        lines = Path(path if path is not None else ENV_FILE).read_text(encoding="utf-8-sig").splitlines()
        found = []
        for line in lines:
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            label, equals, value = line.partition("=")
            if not equals or label.strip() != name:
                continue
            value = value.strip()
            if value.startswith('"'):
                value = json.loads(value)
            elif value.startswith("'") and value.endswith("'"):
                value = value[1:-1]
            if not isinstance(value, str) or any(c in value for c in "\r\n\0"):
                return ""
            found.append(value)
        return found[0] if len(found) == 1 else ""
    except (OSError, ValueError, UnicodeError):
        return ""

def gemini_key(path=None):
    key = read_secret(GEMINI_API_KEY, path)
    return key if key and key.isascii() and not any(c.isspace() for c in key) else ""


def write_secret(name, value, *, path=None):
    """Atomically update one value; the sibling temp file inherits private directory ACLs."""
    if not _NAME.fullmatch(name) or (value is not None and
                                    (not isinstance(value, str) or any(c in value for c in "\r\n\0"))):
        raise ValueError("Invalid secret setting")
    target = Path(path if path is not None else ENV_FILE)
    try:
        lines = target.read_text(encoding="utf-8-sig").splitlines(keepends=True)
    except FileNotFoundError:
        lines = []
    retained = [line for line in lines if line.lstrip().startswith("#")
                or line.partition("=")[0].strip() != name]
    if value is not None:
        if retained and not retained[-1].endswith(("\r", "\n")):
            retained[-1] += "\n"
        retained.append(f"{name}={json.dumps(value)}\n")
    fd, temporary = tempfile.mkstemp(prefix=".env-", dir=target.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.writelines(retained)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, target)
    finally:
        Path(temporary).unlink(missing_ok=True)
