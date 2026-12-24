"""Install reviewed Windows wheels offline into an installer-owned venv."""
from hashlib import file_digest
from pathlib import Path
import json
from urllib.parse import urlsplit, unquote
import re
import stat
import subprocess
from tempfile import TemporaryDirectory


def locked_wheels(lock, wheelhouse):
    root = Path(wheelhouse).resolve(strict=True)
    result = []
    seen = set()
    for line in Path(lock).read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        row = re.fullmatch(r"([a-f0-9]{64})  ([A-Za-z0-9_.+-]+\.whl)", line)
        if not row:
            raise ValueError("The release wheel list is malformed.")
        digest, name = row.groups()
        if name.casefold() in seen:
            raise ValueError("The release lists a wheel more than once.")
        seen.add(name.casefold())
        file = root / name
        info = file.lstat()
        if (not stat.S_ISREG(info.st_mode) or
                getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0)):
            raise ValueError(f"Unexpected local wheel type: {name}")
        with file.open("rb") as source:
            if file_digest(source, "sha256").hexdigest() != digest:
                raise ValueError(f"Wrong checksum for {name}. Restore the verified wheel and retry.")
        result.append(f"{file.as_uri()} --hash=sha256:{digest}")
    if not result:
        raise ValueError("The release wheel list is empty.")
    return result


class DependencyActivationError(ValueError):
    def __init__(self, code):
        super().__init__(code)
        self.failure_code=code


def _run_checked(arguments, code, **kwargs):
    try:
        return subprocess.run(arguments, check=True, **kwargs)
    except (OSError, subprocess.SubprocessError) as failure:
        raise DependencyActivationError(code) from failure


def repair_entries(python, entries):
    """Select damaged already-installed distributions, not all healthy wheels."""
    from first_run_dependency_probe import wheel_versions
    mapping={}
    for entry in entries:
        url=entry.split(" --hash=",1)[0]
        name=unquote(urlsplit(url).path).rsplit("/",1)[-1]
        version=wheel_versions([name])
        key=next(iter(version))
        if key in mapping:
            raise ValueError("Duplicate repair dependency.")
        mapping[key]=(entry,version[key])
    tools=Path(__file__).resolve().parent
    expected={name:row[1] for name,row in mapping.items()}
    script=("import sys,json,pathlib;sys.path.insert(0,sys.argv[1]);"
            "from first_run_dependency_probe import installed_repair_names;"
            "print(json.dumps(installed_repair_names(pathlib.Path(sys.prefix),json.loads(sys.argv[2]))))")
    # A single fixed deadline for the entire environment fails on cold or busy
    # disks even when every distribution is healthy. Bound each batch instead;
    # retry only an explicitly timed-out batch by bisecting it. No result is
    # accepted until all expected distributions have been checked.
    def scan(batch):
        try:
            child=_run_checked([str(python),"-I","-B","-c",script,str(tools),json.dumps(batch)],
                               "dependency_repair_inventory_failed",capture_output=True,text=True,timeout=600)
        except DependencyActivationError as exc:
            if not isinstance(exc.__cause__,subprocess.TimeoutExpired):
                raise
            names=list(batch)
            if len(names)==1:
                raise DependencyActivationError("dependency_repair_inventory_timeout") from exc
            middle=len(names)//2
            print("Repair dependency inventory timed out; checking smaller groups.",flush=True)
            return scan({name:batch[name] for name in names[:middle]})+scan({name:batch[name] for name in names[middle:]})
        damaged=json.loads(child.stdout)
        if (not isinstance(damaged,list) or not all(isinstance(name,str) for name in damaged)
                or len(set(damaged)) != len(damaged) or any(name not in batch for name in damaged)):
            raise ValueError("Invalid managed dependency repair inventory.")
        return damaged
    damaged=[]
    names=list(expected)
    for offset in range(0,len(names),8):
        group=names[offset:offset+8]
        print(f"Checking installed dependencies {offset+1}-{offset+len(group)} of {len(names)}.",flush=True)
        damaged.extend(scan({name:expected[name] for name in group}))
    return [mapping[name][0] for name in damaged]



def pending_install_entries(python,entries):
    """Select missing/wrong-version pins; healthy installed wheels are not reinstalled."""
    from first_run_dependency_probe import wheel_versions
    mapping={}
    for entry in entries:
        filename=unquote(urlsplit(entry.split(" --hash=",1)[0]).path).rsplit("/",1)[-1]
        version=wheel_versions([filename]); name=next(iter(version))
        if name in mapping: raise ValueError("Duplicate installation dependency.")
        mapping[name]=(entry,version[name])
    expected={name:row[1] for name,row in mapping.items()}
    script=("import importlib.metadata as m,json,sys; e=json.loads(sys.argv[1]); pending=[]\n"
            "for name,version in e.items():\n"
            " try: current=m.version(name)\n"
            " except m.PackageNotFoundError: current=None\n"
            " if current!=version: pending.append(name)\n"
            "print(json.dumps(pending))")
    child=_run_checked([str(python),"-I","-B","-c",script,json.dumps(expected)],
                       "dependency_install_inventory_failed",capture_output=True,text=True,timeout=60)
    pending=json.loads(child.stdout)
    if (not isinstance(pending,list) or not all(isinstance(name,str) for name in pending)
            or len(set(pending))!=len(pending) or any(name not in mapping for name in pending)):
        raise ValueError("Invalid managed dependency installation inventory.")
    return [mapping[name][0] for name in pending]


def install_batches(prefix,entries,scratch,*,repair=False):
    """Bound each pip subprocess; a failed group leaves prior valid wheels intact."""
    label="repair" if repair else "install"
    code=f"offline_wheel_{label}_failed"
    for offset in range(0,len(entries),8):
        group=entries[offset:offset+8]
        pinfile=Path(scratch)/f"{label}-wheels-{offset}.txt"
        pinfile.write_text("\n".join(group)+"\n",encoding="utf-8")
        print(f"Offline dependency {label} {offset+1}-{offset+len(group)} of {len(entries)}.",flush=True)
        try:
            _run_checked([*prefix,"install",*(["--force-reinstall"] if repair else []),
                          "--no-index","--no-deps","--require-hashes","--only-binary=:all:",
                          "--no-input","-r",str(pinfile)],code,timeout=600)
        except DependencyActivationError as exc:
            if isinstance(exc.__cause__,subprocess.TimeoutExpired):
                raise DependencyActivationError(f"offline_wheel_{label}_timeout") from exc
            if isinstance(exc.__cause__,subprocess.CalledProcessError):
                print(f"Offline dependency {label} subprocess exit {exc.__cause__.returncode}.",flush=True)
            elif isinstance(exc.__cause__,OSError):
                print(f"Offline dependency {label} could not start ({type(exc.__cause__).__name__}).",flush=True)
            raise

def install_offline(venv, lock, wheelhouse, *, supplemental=()):
    """The caller supplies an owned venv and the trusted release wheel inventory."""
    venv = Path(venv).resolve(strict=True)
    python = venv / "Scripts" / "python.exe"
    if not python.is_file() or not (venv / "pyvenv.cfg").is_file():
        raise ValueError("An installer-managed Windows Python environment is required.")
    entries = locked_wheels(lock, wheelhouse)
    for extra_lock, extra_wheelhouse in supplemental:
        entries.extend(locked_wheels(extra_lock, extra_wheelhouse))
    pending = pending_install_entries(python, entries)
    damaged = repair_entries(python, entries)
    with TemporaryDirectory(prefix="fibo-offline-install-") as scratch:
        prefix = [str(python), "-I", "-m", "pip", "--isolated", "--disable-pip-version-check"]
        if pending:
            install_batches(prefix,pending,scratch)
        if damaged:
            install_batches(prefix,damaged,scratch,repair=True)
        _run_checked([*prefix,"check"],"dependency_metadata_check_failed",timeout=60)


if __name__ == "__main__":
    import argparse
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--venv", required=True, type=Path)
    args.add_argument("--lock", required=True, type=Path)
    args.add_argument("--wheelhouse", required=True, type=Path)
    values = args.parse_args()
    install_offline(values.venv, values.lock, values.wheelhouse)
