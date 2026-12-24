"""Verify small release-bundled offline XGrammar dependency addendum."""
from pathlib import Path
from urllib.parse import urlsplit
from hashlib import file_digest
import json, re
from first_run_flow import _destination
from first_run_offline_wheels import locked_wheels

PACKAGES = {"xgrammar", "apache-tvm-ffi", "jsonschema", "jsonschema-specifications", "referencing", "rpds-py"}
def xgrammar_bundle(docs):
    docs=Path(docs).resolve(strict=True)
    provenance=_destination(docs,"xgrammar-wheel-provenance.json")
    lock=_destination(docs,"xgrammar-wheel-hashes.sha256")
    wheelhouse=_destination(docs,"xgrammar-wheels")
    rows=json.loads(provenance.read_text(encoding="utf-8-sig"))
    if len(rows)!=len(PACKAGES) or {r["package"] for r in rows}!=PACKAGES:
        raise ValueError("Incomplete XGrammar wheel inventory.")
    names=[]
    expected=[]
    for row in rows:
        filename=row["filename"]
        source=urlsplit(row["url"])
        if (not re.fullmatch(r"[A-Za-z0-9_.+-]+\.whl",filename)
            or source.scheme!="https" or source.netloc!="files.pythonhosted.org"
            or not source.path.startswith("/packages/") or not source.path.endswith("/"+filename)
            or source.query or source.fragment or not re.fullmatch(r"[a-f0-9]{64}",row["sha256"])):
            raise ValueError("Invalid XGrammar wheel provenance.")
        path=_destination(wheelhouse,filename)
        if not path.is_file() or path.stat().st_size!=row["size"]:
            raise ValueError("Missing XGrammar wheel: "+filename)
        with path.open("rb") as stream:
            if file_digest(stream,"sha256").hexdigest()!=row["sha256"]:
                raise ValueError("Invalid XGrammar wheel checksum: "+filename)
        names.append(filename)
        expected.append(row["sha256"]+"  "+filename)
    if lock.read_text(encoding="utf-8").splitlines()!=expected:
        raise ValueError("XGrammar lock differs from provenance.")
    if len(locked_wheels(lock,wheelhouse))!=len(PACKAGES):
        raise ValueError("Incomplete XGrammar wheel lock.")
    return lock,wheelhouse,tuple(names)
