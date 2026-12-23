"""Keep first-run checks inside one installer-owned Studio lifetime."""
from contextlib import ExitStack, contextmanager
import json
import re
import subprocess

from first_run_flow import Probes
from first_run_gpu_proof import prove_edit


@contextmanager
def managed_verification(open_owned_studio, *, ready_timeout=180, edit_timeout=720, require_cuda=False, edit_runner=None, repeats=1, dependencies=None):
    """Build lazy setup probes around the supplied isolated Studio factory.

    Preflight and declined setup never open a process. A failed check still
    exits the same context and cleans up its process and disposable data.
    """
    with ExitStack() as stack:
        probe = None

        def owned():
            nonlocal probe
            if probe is None:
                probe = stack.enter_context(open_owned_studio())
            return probe

        def editor():
            return owned().editor()

        def capabilities():
            return owned().wait_for_capabilities(ready_timeout)

        def gpu_edit():
            studio = owned()
            attempts = []
            if type(repeats) is not int or not 1 <= repeats <= 3:
                raise ValueError("Invalid GPU verification repeat count.")
            for _ in range(repeats):
                cuda_selected = False
                try:
                    cuda_selected = require_cuda and studio.request("/__setup/device") == {"cuda_selected": True}
                    if require_cuda and not cuda_selected:
                        job = {"complete":False,"image_valid":False,"failure_code":"cuda_not_verified"}
                    else:
                        job = (edit_runner or prove_edit)(studio, timeout=edit_timeout)
                except Exception as failure:
                    job = {"complete":False,"image_valid":False,"failure_code":"gpu_probe_exception",
                           "error_type":type(failure).__name__}
                if not isinstance(job, dict):
                    job = {"complete":False,"image_valid":False,"failure_code":"invalid_gpu_result"}
                if repeats == 1:
                    return job
                job = {**job, "cuda_selected":cuda_selected}
                attempts.append(job)
                if job.get("complete") is not True or job.get("image_valid") is not True:
                    return {"complete":False,"image_valid":False,"attempts":attempts}
            return {"complete":True,"image_valid":True,"attempts":attempts}

        yield Probes(editor, capabilities, gpu_edit, dependencies=dependencies)


def installed_gpu_edit(install_root, studio, *, timeout):
    """Use the managed editor Python, not the dependency-free setup bootstrap."""
    from first_run_editor_process import verification_target

    root, python, _, _ = verification_target(install_root)
    tools = root / "tools"
    script = ("import sys,json; sys.path.insert(0,sys.argv[1]); "
              "from first_run_studio_probe import StudioProbe; "
              "from first_run_gpu_proof import prove_edit; "
              "probe=StudioProbe(int(sys.argv[2])); "
              "assert probe.request('/__setup/device')=={'cuda_selected':True}; "
              "diagnostics={}; result=prove_edit(probe,timeout=float(sys.argv[3]),diagnostics=diagnostics); "
              "print(json.dumps(dict(result,**diagnostics)))")
    child = subprocess.run([str(python), "-I", "-B", "-c", script, str(tools),
                            str(studio.port), str(timeout)], cwd=root,
                           stdin=subprocess.DEVNULL, capture_output=True, text=True,
                           timeout=timeout + 30,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if child.returncode:
        raise RuntimeError("The managed Python GPU verification subprocess failed.")
    result = json.loads(child.stdout)
    if (not isinstance(result, dict) or not {"complete","image_valid"} <= result.keys()
            or not result.keys() <= {"complete","image_valid","failure_code"}
            or any(type(result[key]) is not bool for key in ("complete","image_valid"))
            or ("failure_code" in result and
                (not isinstance(result["failure_code"],str) or not re.fullmatch(r"[a-z_]{1,80}",result["failure_code"])))):
        raise ValueError("Invalid managed Python GPU verification result.")
    return result


@contextmanager
def verify_installed_studio(install_root):
    from first_run_editor_process import isolated_editor
    from first_run_dependency_probe import verify_installed_dependencies
    with managed_verification(lambda: isolated_editor(install_root, start_worker=True),
                              require_cuda=True, repeats=2,
                              dependencies=lambda: verify_installed_dependencies(install_root),
                              edit_runner=lambda probe, timeout: installed_gpu_edit(
                                  install_root, probe, timeout=timeout)) as probes:
        yield probes
