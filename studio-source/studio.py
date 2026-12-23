"""Stable FIBO Studio entry point; implementation lives in src."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "src"))

if __name__ == "__main__":
    import runpy

    if (ROOT / "runtime/managed-install").is_file():
        sys.path.insert(0, str(ROOT / "tools"))
        from first_run_setup_session import SetupBusy, setup_lock

        try:
            # Exclude Repair/Resume for the lifetime of the managed editor.
            # Setup's disposable probe uses its own entry point and data.
            with setup_lock(ROOT):
                runpy.run_module("studio_app", run_name="__main__")
        except SetupBusy:
            raise SystemExit("Close this Studio window or wait for Setup or Repair to finish.")
    else:
        runpy.run_module("studio_app", run_name="__main__")
else:
    import studio_app
    sys.modules[__name__] = studio_app
