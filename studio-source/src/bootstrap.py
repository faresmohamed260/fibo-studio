"""Load the Space's pinned FIBO source on WANDA's existing Diffusers runtime."""
import importlib.util
import sys
import types
from pathlib import Path

SOURCE = Path(__file__).resolve().parent.parent / "runtime" / "cache"

def load_file(name, filename):
    spec = importlib.util.spec_from_file_location(name, SOURCE / filename)
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module

def load_fibo_source():
    import diffusers.models
    import diffusers.pipelines
    pkg = types.ModuleType("diffusers.pipelines.bria_fibo2")
    pkg.__path__ = []
    sys.modules[pkg.__name__] = pkg
    diffusers.pipelines.bria_fibo2 = pkg
    model = load_file("diffusers.models.transformers.transformer_bria_fibo2", "transformer.py")
    diffusers.models.BriaFibo2Transformer2DModel = model.BriaFibo2Transformer2DModel
    for filename in ("pipeline_output", "text_images", "pipeline_bria_fibo2"):
        actual = "pipeline" if filename == "pipeline_bria_fibo2" else filename
        load_file(f"{pkg.__name__}.{filename}", f"{actual}.py")

