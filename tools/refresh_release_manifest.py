"""Generate the Pinokio release inventory from the reviewed Studio tree."""
import argparse
from collections import OrderedDict
from hashlib import file_digest,sha256
import json
from pathlib import Path
import re
import sys

ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/"studio-source"
sys.path.insert(0,str(SOURCE/"tools"))
from first_run_release_setup import release_components
from first_run_source_policy import public_components
sys.path.insert(0,str(SOURCE/"src"))
from pixel_policy import browser_policy
from build_web import verify_source

def canonical(value):
    return json.dumps(value,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode("ascii")
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--source-revision",required=True)
    p.add_argument("--source-archive-sha256")
    p.add_argument("--worker-failure-source-revision",required=True)
    args=p.parse_args()
    if not re.fullmatch("[a-f0-9]{40}",args.source_revision):
        raise ValueError("Pin the reviewed Studio source revision.")
    if not re.fullmatch("[a-f0-9]{40}",args.worker_failure_source_revision):
        raise ValueError("Pin the reviewed worker-failure source revision.")
    if args.source_archive_sha256 and not re.fullmatch("[a-f0-9]{64}",args.source_archive_sha256):
        raise ValueError("Invalid baseline app archive hash.")
    # The browser embeds a policy generated from the authoritative Python owner;
    # refuse release pinning if the shipped bundle and policy have drifted.
    web=SOURCE/"web"
    verify_source(web)  # Refuse artifact drift before any release pins are written.
    web_release=json.loads((web/"release.json").read_text(encoding="utf-8"))
    module=web/web_release["module"]
    text=module.read_text(encoding="utf-8")
    rows=re.findall(r"(?m)^const PIXEL_POLICY=(\{[^;\n]+\});$",text)
    if len(rows)!=1 or json.loads(rows[0])!=browser_policy():
        raise ValueError("Browser pixel policy differs from the backend policy.")
    files={}
    for item in sorted(SOURCE.rglob("*")):
        if item.is_symlink():raise ValueError("Source contains a redirected file")
        if item.is_file():
            name=item.relative_to(SOURCE).as_posix()
            if "__pycache__" in name or name.endswith(".pyc"):raise ValueError("Build from clean Studio source")
            with item.open("rb") as f: digest=file_digest(f,"sha256").hexdigest()
            files[name]={"sha256":digest,"bytes":item.stat().st_size}
    if not files or "src/studio_app.py" not in files or "web/studio.html" not in files:
        raise ValueError("Studio source is incomplete.")
    docs=SOURCE/"docs"
    rows=public_components(docs,release_components(docs))
    assets=OrderedDict()
    for c in rows:
        a=c.artifact
        record=assets.setdefault(a.sha256,{"sha256":a.sha256,"bytes":a.bytes,"url":a.source,
                                 "destination":c.relative_destination,"destinations":[]})
        if record["bytes"]!=a.bytes or record["url"]!=a.source:
            raise ValueError("Inconsistent duplicate approved file")
        record["destinations"].append(c.relative_destination)
    declared=json.loads((docs/"first-run-mirror-coverage-qa.json").read_text())
    expected={r["sha256"] for k in ("runtime","models","qwen_support") for r in declared[k]}
    if set(assets)!=expected:raise ValueError("Mirror coverage differs from runtime inputs.")
    manifest={"format":"studio-pinokio-release-v1","platform":"win32-x64",
              "studio":{"source_revision":args.source_revision,"sha256":sha256(canonical(files)).hexdigest(),
                        "source_archive_sha256":args.source_archive_sha256,
                        "worker_failure_source_revision":args.worker_failure_source_revision},
              "payload":list(assets.values()),
              "space":{"activation_bytes":sum(c.artifact.activation_bytes for c in rows),
                       "scratch_bytes":max(c.artifact.scratch_bytes for c in rows)}}
    (ROOT/"app-files.json").write_text(json.dumps(files,sort_keys=True,indent=2)+"\n",encoding="utf-8")
    (ROOT/"release-manifest.json").write_text(json.dumps(manifest,indent=2)+"\n",encoding="utf-8")
    print(f"Pinned {len(files)} Studio source files and {len(assets)} unique mirrored payloads.")
if __name__=="__main__":main()
