"""Mandatory local frontend pre-release gate. Run on the reviewed candidate, not the live app."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from build_web import verify_source
from payload_integrity import canonical, owned, verified

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "studio-source" / "web"
BASELINE = ROOT / "tests" / "visual" / "web"

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def check_pins():
    module = verify_source(WEB)
    pins = json.loads((ROOT / "app-files.json").read_text())
    manifest = json.loads((ROOT / "release-manifest.json").read_text())
    if hashlib.sha256(canonical(pins)).hexdigest() != manifest["studio"]["sha256"]:
        raise ValueError("Release manifest does not identify the pinned source.")
    web_pins = {name for name in pins if name.startswith("web/")}
    actual = {p.relative_to(ROOT / "studio-source").as_posix()
              for p in WEB.rglob("*") if p.is_file()}
    if web_pins != actual or any(not verified(owned(ROOT / "studio-source", name), pins[name]) for name in web_pins):
        raise ValueError("Pinned web artifact inventory differs from the canonical build.")
    return module, sha(ROOT / "app-files.json"), sha(ROOT / "release-manifest.json")

def run(args, log, timeout):
    result = subprocess.run(args, cwd=ROOT, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, encoding="utf-8",
                            errors="replace", timeout=timeout,
                            env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1", "PYTHONIOENCODING": "utf-8"})
    log.write_text(result.stdout, encoding="utf-8")
    print(result.stdout, flush=True)
    if result.returncode:
        raise RuntimeError(f"Gate failed: {log.name} ({result.returncode})")
    return result.stdout

def main():
    # Browser evidence includes arbitrary Unicode prompt text on Windows.
    sys.stdout.reconfigure(encoding="utf-8", errors="backslashreplace")
    sys.stderr.reconfigure(encoding="utf-8", errors="backslashreplace")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifacts", required=True, type=Path)
    args = parser.parse_args()
    a = args.artifacts.resolve()
    if a.exists() or a == ROOT or ROOT in a.parents:
        raise ValueError("Use a new external QA evidence directory.")
    a.mkdir(parents=True)
    initial = check_pins()
    accepted = run([sys.executable, "-B", "tests/test_frontend_source_qa.py"], a/"source-tests.log", 180)
    if not re.search(r"(?m)^OK\s*$", accepted) or not re.search(r"(?m)^Ran 14 tests ", accepted):
        raise RuntimeError("Required source tests missing or skipped.")
    terminal = run(["node", "tests/browser/terminal-composer-contract.cjs", str(WEB)], a/"terminal-tests.log", 120)
    summary = json.loads(terminal.splitlines()[-1])
    if (summary["total"], summary["passed"], summary["failed"], summary["module"]) != (10, 10, 0, initial[0]):
        raise RuntimeError("Required terminal checks missing.")
    visual = run(["node", "tools/qa-web-visual.cjs", "--web", str(WEB), "--baseline", str(BASELINE),
                  "--artifacts", str(a/"browser")], a/"browser.log", 600)
    if f"VISUAL GATE PASSED: {len(list(BASELINE.glob('*.png')))} screenshots;" not in visual:
        raise RuntimeError("Full browser run is not proven.")
    owner = run([sys.executable, "-B", "tests/test_editor_ui_contract.py", "SourceOwnership"], a/"editor-owner-tests.log", 180)
    if not re.search(r"(?m)^OK\s*$", owner) or not re.search(r"(?m)^Ran 6 tests ", owner):
        raise RuntimeError("Required editor ownership tests missing or skipped.")
    cache = run(["node", "tests/browser/editor-ui-cache-contract.cjs", str(WEB)], a/"editor-cache-tests.log", 120)
    c = json.loads(cache.splitlines()[-1])
    if (c["total"], c["passed"], c["failed"], c["module"]) != (6, 6, 0, initial[0]):
        raise RuntimeError("Required editor image cache tests missing.")
    run(["node", "tools/qa-web-visual.cjs", "--editor-ui-contract", "--web", str(WEB),
         "--artifacts", str(a/"editor-browser")], a/"editor-browser.log", 600)
    b = json.loads((a/"editor-browser"/"editor-ui-results.json").read_text(encoding="utf-8"))
    if (b["total"], b["passed"], b["failed"], b["module"]) != (29, 29, 0, initial[0]):
        raise RuntimeError("Required editor interaction checks missing.")
    if initial != check_pins():
        raise RuntimeError("Candidate changed during qualification.")
    evidence = {"module": initial[0], "app_files_sha256": initial[1], "release_manifest_sha256": initial[2],
                "source_tests": 14, "terminal_checks": 10, "screenshots": len(list(BASELINE.glob("*.png"))), "editor_owner_tests": 6, "editor_cache_tests": 6, "editor_browser_tests": 29}
    (a/"passed.json").write_text(json.dumps(evidence, indent=2)+"\n", encoding="utf-8")
    print("FRONTEND RELEASE GATE PASSED", flush=True)

if __name__ == "__main__":
    main()
