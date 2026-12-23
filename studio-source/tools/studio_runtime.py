"""All supported Studio entry points select and verify the same core runtime."""
from importlib.metadata import distributions
from pathlib import Path
import os
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
PINNED_PYTHON = (3, 12, 9)
NAME = re.compile(r"[-_.]+")


def normalize(name):
    return NAME.sub("-", name).lower()


def verify():
    managed = (ROOT / "runtime/managed-install").is_file()
    expected = ROOT / ("runtime/studio-venv" if managed else ".venv")
    if tuple(sys.version_info[:3]) != PINNED_PYTHON or Path(sys.prefix).resolve() != expected.resolve():
        raise ValueError("Studio requires its own pinned Python 3.12.9 environment.")
    if managed and Path(sys.base_prefix).resolve() != (ROOT / "runtime/python").resolve():
        raise ValueError("Managed Studio cannot use system Python. Run setup Repair.")
    pins = {normalize(name): version for name, version in re.findall(
        r"^([\w.-]+)==([^\s\\]+)", (ROOT / "requirements-studio.lock").read_text(encoding="utf-8"), re.M)}
    if not pins:
        raise ValueError("The Studio dependency lock is missing or empty.")
    if managed:
        # The verified CPython package provides this exact ensurepip version.
        pins["pip"] = "24.3.1"
    site = expected / ("Lib/site-packages" if os.name == "nt" else
                       f"lib/python{sys.version_info.major}.{sys.version_info.minor}/site-packages")
    installed = {}
    for item in distributions():
        name = normalize(item.metadata["Name"])
        if name in installed or not Path(item.locate_file("")).resolve().is_relative_to(site.resolve()):
            raise ValueError(f"Studio dependency {name} is duplicated or outside the pinned runtime.")
        installed[name] = item.version
    mismatched = sorted(name for name in pins.keys() | installed.keys() if pins.get(name) != installed.get(name))
    if mismatched:
        raise ValueError("Unexpected, missing or mismatched Studio dependencies: " + ", ".join(mismatched))


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("check", "serve", "test", "open"):
        return 2
    mode = sys.argv[1]
    try:
        verify()
    except (OSError, ValueError, KeyError, TypeError) as exc:
        repair = ("Run setup Repair." if (ROOT / "runtime/managed-install").is_file()
                  else "Run tools/Setup-StudioCore.ps1 to repair the pinned runtime.")
        print(f"{exc} {repair}", file=sys.stderr)
        return 1
    if mode == "check":
        return 0
    if mode == "open":
        if not (ROOT / "runtime/managed-install").is_file():
            return 2
        sys.argv[1:] = ["--open-managed"]
    sys.path.insert(0, str(ROOT / "src"))
    if mode == "test":
        sys.path.insert(0, str(ROOT))
        os.chdir(ROOT)
        result = unittest.TextTestRunner(verbosity=1).run(unittest.defaultTestLoader.discover(str(ROOT / "tests")))
        return 0 if result.wasSuccessful() else 1
    import runpy
    runpy.run_path(str(ROOT / "studio.py"), run_name="__main__")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
