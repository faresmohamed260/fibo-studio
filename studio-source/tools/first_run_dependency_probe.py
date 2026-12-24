"""Verify and repair the final installed Python/AI dependency closure offline."""
import importlib
import importlib.metadata
from hashlib import file_digest, sha256
from base64 import urlsafe_b64encode
import json
import os
from pathlib import Path
import re
import subprocess
import sys

CORE_IMPORTS = ("aiohttp", "requests", "PIL.Image", "numpy", "scipy.ndimage")
AI_IMPORTS = ("torch", "torchvision", "torchaudio", "av", "safetensors.torch",
              "transformers", "diffusers", "sam2", "gguf", "pydantic",
              "comfy_aimdo", "comfy_aimdo.control", "comfy_aimdo.host_buffer", "comfy_kitchen", "bria_vgl.dialects.thales",
              "bria_vgl.prompting", "boltons.iterutils", "xgrammar", "tvm_ffi",
              "jsonschema", "jsonschema_specifications", "referencing", "rpds")


class DependencyClosureError(ValueError):
    def __init__(self, code, component):
        super().__init__(code)
        self.code=code
        self.component=component


def wheel_versions(names):
    versions={}
    for filename in names:
        parts=filename.split("-")
        if len(parts)<5 or not filename.endswith(".whl"):
            raise ValueError("Malformed dependency wheel inventory.")
        name=re.sub(r"[-_.]+","-",parts[0]).lower()
        if name in versions:
            raise ValueError("Duplicate dependency distribution.")
        versions[name]=parts[1]
    return versions


def verify_distribution_inventory(environment, expected, locate=importlib.metadata.distribution, *, verify_hashes=True):
    environment=Path(environment).resolve(strict=True)
    count=0
    for name,version in expected.items():
        try:
            dist=locate(name)
        except importlib.metadata.PackageNotFoundError as exc:
            raise DependencyClosureError("missing_distribution",name) from exc
        files=dist.files
        if dist.version != version or not files:
            raise DependencyClosureError("wrong_distribution_version_or_record",name)
        for entry in files:
            if str(entry).endswith((".pyc",".pyo")):
                continue
            path=Path(dist.locate_file(entry))
            try:
                resolved=path.resolve(strict=True)
            except OSError as exc:
                raise DependencyClosureError("missing_distribution_file",name) from exc
            if not resolved.is_relative_to(environment) or not resolved.is_file():
                raise DependencyClosureError("foreign_distribution_file",name)
            if getattr(entry,"size",None) is not None and resolved.stat().st_size != entry.size:
                raise DependencyClosureError("changed_distribution_file",name)
            pin=getattr(entry,"hash",None)
            if verify_hashes and pin is not None:
                if pin.mode not in ("sha256","sha384","sha512"):
                    raise DependencyClosureError("unsupported_distribution_hash",name)
                with resolved.open("rb") as stream:
                    actual=urlsafe_b64encode(file_digest(stream,pin.mode).digest()).decode().rstrip("=")
                if actual != pin.value:
                    raise DependencyClosureError("changed_distribution_file",name)
        count+=1
    return count


def installed_repair_names(environment,expected,locate=importlib.metadata.distribution):
    damaged=[]
    for name,version in expected.items():
        try: dist=locate(name)
        except importlib.metadata.PackageNotFoundError: continue
        if dist.version != version: continue
        try: verify_distribution_inventory(environment,{name:version},locate)
        except DependencyClosureError as error:
            if error.code == "foreign_distribution_file":
                raise
            damaged.append(name)
    return damaged


def _verify_vendor(root):
    from first_run_flow import _destination
    vendor=_destination(root,"runtime/vgl_vendor")
    manifest=_destination(vendor,"manifest.json")
    if not manifest.is_file() or manifest.stat().st_size>32768:
        raise DependencyClosureError("missing_vendor_manifest","vgl_vendor")
    pins=json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(pins,dict) or not pins or len(pins)>100:
        raise DependencyClosureError("invalid_vendor_manifest","vgl_vendor")
    for relative,digest in pins.items():
        path=_destination(vendor,relative)
        if not path.is_file() or not isinstance(digest,str) or sha256(path.read_bytes()).hexdigest()!=digest:
            raise DependencyClosureError("invalid_vendor_resource","vgl_vendor")
    return vendor


def validate_import_origin(module, allowed, name):
    """Validate every real import path, including PEP 420 namespace packages."""
    filename=getattr(module,"__file__",None)
    try:
        if filename is not None:
            paths=[(Path(filename).resolve(strict=True),False)]
        else:
            spec=getattr(module,"__spec__",None)
            if (spec is None or spec.origin is not None or
                    not isinstance(spec.loader,importlib.machinery.NamespaceLoader) or
                    spec.submodule_search_locations is None):
                raise ValueError("Module has no verifiable import origin")
            locations=tuple(spec.submodule_search_locations)
            if not locations or tuple(getattr(module,"__path__",())) != locations:
                raise ValueError("Namespace search paths are incomplete")
            paths=[(Path(path).resolve(strict=True),True) for path in locations]
    except (OSError,TypeError,ValueError) as exc:
        raise DependencyClosureError("required_import_failed",name) from exc
    if any(not (path.is_dir() if directory else path.is_file()) or
            not any(path.is_relative_to(Path(base).resolve(strict=True)) for base in allowed)
            for path,directory in paths):
        raise DependencyClosureError("foreign_import_origin",name)


def _probe(root,role,expected):
    root=Path(root).resolve(strict=True)
    environment=root/("runtime/studio-venv" if role=="studio" else "runtime/ai/.venv")
    if Path(sys.prefix).resolve()!=environment.resolve() or Path(sys.base_prefix).resolve()!=(root/"runtime/python").resolve():
        raise DependencyClosureError("foreign_python",role)
    count=verify_distribution_inventory(environment,expected)
    allowed=[environment]
    if role=="ai":
        os.environ["TVM_FFI_DISABLE_TORCH_C_DLPACK"]="1"
        vendor=_verify_vendor(root)
        sys.path.insert(0,str(vendor))
        allowed.append(vendor)
    modules=CORE_IMPORTS if role=="studio" else AI_IMPORTS
    for name in modules:
        try:
            module=importlib.import_module(name)
        except Exception as exc:
            raise DependencyClosureError("required_import_failed",name) from exc
        validate_import_origin(module,allowed,name)
    if role=="ai":
        from PIL import Image
        from bria_vgl.dialects.thales import EditImageWithMask, EditImages, Generate, Inspire
        from bria_vgl.prompting import render_prompts
        image=Image.new("RGB",(32,32),"red")
        mask=Image.new("L",(32,32),255)
        for payload in (EditImages(prompt="change color",images=[image]),
                        EditImageWithMask(prompt="change color",image=image,mask=mask),
                        Generate(prompt="a sample"),Inspire(prompt="a sample",image=image)):
            req=payload.to_request()
            if not all(text.strip() for text in render_prompts(req.prompts,req.context)):
                raise DependencyClosureError("prompt_template_invalid","bria_vgl")
    return {"complete":True,"distributions":count,"imports":len(modules)}


def verify_installed_dependencies(install_root):
    from first_run_flow import _destination
    root=Path(install_root).resolve(strict=True)
    docs=_destination(root,"docs")
    core=json.loads((docs/"windows-studio-core-wheels.json").read_text(encoding="utf-8"))
    ai=json.loads((docs/"windows-ai-wheel-sources.json").read_text(encoding="utf-8"))
    roles={}
    for role,catalog,relative in (("studio",core,"runtime/studio-venv/Scripts/python.exe"),
                                  ("ai",ai,"runtime/ai/.venv/Scripts/python.exe")):
        python=_destination(root,relative)
        names=[row["filename"] for row in catalog["wheels"]]
        if role=="ai":
            from first_run_xgrammar_wheels import xgrammar_bundle
            _, _, extra_names=xgrammar_bundle(docs)
            names.extend(extra_names)
        expected=wheel_versions(names)
        module=_destination(root,"tools/first_run_dependency_probe.py")
        script=("import sys,runpy;sys.path.insert(0,sys.argv[1]);sys.argv=sys.argv[2:];"
                "runpy.run_path(sys.argv[0],run_name='__main__')")
        try:
            child=subprocess.run([str(python),"-I","-B","-c",script,str(module.parent),str(module),
                                  str(root),role,json.dumps(expected)],cwd=root,text=True,capture_output=True,
                                 stdin=subprocess.DEVNULL,timeout=600,creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0))
            proof=json.loads(child.stdout.splitlines()[-1])
            if (child.returncode or not isinstance(proof,dict) or proof.get("complete") is not True
                    or proof.get("distributions") != len(expected)):
                proof=proof if isinstance(proof,dict) else {}
                component=proof.get("component","unknown")
                code=proof.get("failure_code","dependency_probe_failed")
                if not isinstance(component,str) or not re.fullmatch(r"[A-Za-z0-9_.-]{1,100}",component):
                    component="unknown"
                if not isinstance(code,str) or not re.fullmatch(r"[a-z_]{1,100}",code):
                    code="dependency_probe_failed"
                return {"complete":False,"failure_code":role+"_"+code,"component":component,"roles":roles}
        except (OSError,IndexError,ValueError,subprocess.SubprocessError) as failure:
            return {"complete":False,"failure_code":role+"_closure_failed","error_type":type(failure).__name__,"roles":roles}
        roles[role]=proof
    return {"complete":True,"roles":roles}


if __name__=="__main__":
    try:
        root,role,expected=sys.argv[1:]
        print(json.dumps(_probe(root,role,json.loads(expected))))
    except DependencyClosureError as failure:
        print(json.dumps({"complete":False,"failure_code":failure.code,"component":failure.component}))
        raise SystemExit(1)
    except Exception as failure:
        print(json.dumps({"complete":False,"failure_code":"installed_dependency_invalid",
                         "error_type":type(failure).__name__}))
        raise SystemExit(1)
