"""Absolute locations for the local FIBO Studio installation."""
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
WEB = ROOT / "web"
CONFIG = ROOT / "config"
PRIVATE = CONFIG / "private"
DATA = ROOT / "data"
UPLOADS = DATA / "uploads"
OUTPUTS = DATA / "outputs"
PROJECTS = DATA / "projects"
RUNTIME = ROOT / "runtime"
CACHE = RUNTIME / "cache"
COMFY = RUNTIME / "comfy"
# Existing installs stay on their current layout. The guided installer opts in
# before first launch; when present, missing components must not fall back.
MANAGED_INSTALL = (RUNTIME / "managed-install").is_file()
WORKSPACE = RUNTIME / "ai" if MANAGED_INSTALL else ROOT.parent / "Workspace"
AI_PYTHON = WORKSPACE / ".venv" / "Scripts" / "python.exe"
COMFY_MAIN = (WORKSPACE / "ComfyUI" / "main.py" if MANAGED_INSTALL else
              ROOT.parent / "Runtime" / "ComfyUI-Installs" / "ComfyUI" / "ComfyUI" / "main.py")
LOGS = ROOT / "logs"
TOOLS = ROOT / "tools"

QWEN_SUPPORT_FILES = ("config.json", "tokenizer.json", "tokenizer_config.json",
                      "preprocessor_config.json", "video_preprocessor_config.json")


def missing_managed_qwen_support():
    """Check provisioned support file presence without rehashing on health polls."""
    if not MANAGED_INSTALL:
        return None
    return next((name for name in QWEN_SUPPORT_FILES if not (CACHE / name).is_file()), None)

def configure_setup_probe(directory):
    """Use disposable data and settings only in a setup verification process."""
    global CONFIG, PRIVATE, DATA, UPLOADS, OUTPUTS, PROJECTS, COMFY, LOGS
    directory = Path(directory)
    owned = directory.resolve(strict=True)
    if (not MANAGED_INSTALL or owned.parent != RUNTIME.resolve(strict=True) or
            not owned.name.startswith(".fibo-setup-probe-") or directory.is_symlink()):
        raise ValueError("Setup verification requires its own managed runtime folder.")
    DATA = owned / "data"
    CONFIG = owned / "config"
    PRIVATE = CONFIG / "private"
    UPLOADS = DATA / "uploads"
    OUTPUTS = DATA / "outputs"
    PROJECTS = DATA / "projects"
    COMFY = owned / "comfy"
    LOGS = owned / "logs"
    return owned
