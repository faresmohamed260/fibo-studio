"""Activate reviewed Studio-specific files after Pinokio downloads them.

No download, preflight hardware policy, custom setup UI, or launch here.
"""
import json
import os
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"tools"))
from payload_integrity import (APP,CACHE,SOURCE,PREPARED,READY,PUBLIC,QA_FILE,release,
    digest_manifest,ordinary,owned,verified,copy_verified,write_atomic,pending_assets,canonical)

sys.path.insert(0,str(SOURCE/"tools"))
from first_run_release_setup import release_components,release_finalizer
from first_run_source_policy import public_components
from first_run_flow import _destination
from first_run_setup_session import setup_lock
from first_run_transfer import activate_verified
from first_run_dependency_probe import verify_installed_dependencies

def activate():
    if sys.platform!="win32" or tuple(sys.version_info[:3])!=(3,12,9):
        raise ValueError("Activate with the verified private Windows Python 3.12.9")
    if Path(sys.executable).resolve()!=owned(APP,"runtime/python/python.exe"):
        raise ValueError("Use the approved app-owned Python")
    with setup_lock(APP):
        manifest,static=release()
        prepared=json.loads(ordinary(PREPARED).read_text())
        if prepared!={"manifest_sha256":digest_manifest(manifest),"local_only":QA_FILE.exists()}:
            raise ValueError("Prepare the exact release again")
        ordinary(READY).unlink(missing_ok=True)
        # All downloads must be verified before app activation, including QA cache.
        if list(pending_assets(manifest["payload"],CACHE)):
            raise ValueError("An approved payload is missing or corrupt")
        for name,pin in static.items():
            copy_verified(owned(SOURCE,name),owned(APP,name),pin)
        docs=owned(APP,"docs")
        originals=release_components(docs)
        public=public_components(docs,originals)
        manifest_rows={a["sha256"]:a for a in manifest["payload"]}
        actual=set()
        for c in public:
            a=c.artifact
            row=manifest_rows.get(a.sha256)
            if (row is None or a.bytes!=row["bytes"] or a.source!=row["url"]
                or c.relative_destination not in row["destinations"]):
                raise ValueError("Payload differs from the reviewed runtime plan")
            actual.add((a.sha256,c.relative_destination))
        expected={(a["sha256"],d) for a in manifest["payload"] for d in a["destinations"]}
        if actual!=expected:raise ValueError("Incomplete release destinations")
        os.environ.update(PIP_NO_INDEX="1",PIP_DISABLE_PIP_VERSION_CHECK="1",
                          HF_HUB_OFFLINE="1",TRANSFORMERS_OFFLINE="1",PYTHONNOUSERSITE="1")
        # Prior proven package-specific activation functions are reused, not
        # the standalone setup planner, UI, preflight or hardware gate.
        for c in originals:
            a=c.artifact
            target=_destination(APP,c.relative_destination)
            activate_verified(owned(CACHE,a.sha256),target,a)
        for c in originals:
            if c.activate is not None:c.activate(_destination(APP,c.relative_destination),APP)
        release_finalizer(docs,owned(APP,"docs/setup-custom-nodes.zip"))(APP,originals)
        proof=verify_installed_dependencies(APP)
        if proof.get("complete") is not True:
            raise ValueError("Installed dependencies did not verify: "+str(proof.get("failure_code","unknown")))
        ready={"format":"studio-pinokio-ready-v1","manifest_sha256":digest_manifest(manifest),
               "dependencies":proof,"ai_ready":False}
        write_atomic(READY,canonical(ready))
        ordinary(PUBLIC).unlink(missing_ok=True)
        ordinary(PREPARED).unlink(missing_ok=True)
        print("Studio installed and dependencies verified. AI readiness is checked at launch.",flush=True)

if __name__=="__main__":
    try:activate()
    except Exception as failure:
        print("Error: "+str(failure),file=sys.stderr,flush=True);raise SystemExit(1)
