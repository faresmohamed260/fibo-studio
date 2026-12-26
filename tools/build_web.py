"""Assemble FIBO's versioned web assets deterministically from frontend inputs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile

ROOT = Path(__file__).resolve().parent.parent
MODULE = re.compile(r"studio-app\.[a-f0-9]{64}\.mjs")
TOKEN = b"__FIBO_STUDIO_MODULE__"
FRAGMENTS = ("editor-ownership.js.part", "bootstrap.js.part", "vendor/react-and-components.js.part", "studio.js.part")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def build(source, output):
    # Git and editor line-ending settings must not affect the release.
    def content(path):
        return path.read_bytes().replace(b"\r\n", b"\n")

    source, output = source.resolve(), output.resolve()
    if output.exists() or output == ROOT / "studio-source" / "web" or source in output.parents:
        raise ValueError("Use a new build directory outside frontend/ and web/.")
    code = b"".join(content(source / p) for p in FRAGMENTS)
    name = "studio-app." + sha(code) + ".mjs"
    template = content(source / "studio.html")
    if template.count(TOKEN) != 1:
        raise ValueError("The Studio page must reference exactly one built module.")
    files = {"studio.html": template.replace(TOKEN, name.encode()), name: code}
    for item in sorted((source / "example_images").glob("*.jpg")):
        files["example_images/" + item.name] = item.read_bytes()
    if not any(p.startswith("example_images/") for p in files):
        raise ValueError("Example image inputs are missing.")
    manifest = {"schema": 1, "entry": "studio.html", "module": name,
                "files": {p: sha(data) for p, data in files.items()}}
    output.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix=".fibo-web-", dir=output.parent))
    try:
        for p, data in files.items():
            target = stage / p
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        (stage / "release.json").write_text(json.dumps(manifest, sort_keys=True, indent=2) + "\n",
                                          encoding="utf-8", newline="\n")
        verify(stage)
        stage.rename(output)
    finally:
        if stage.exists():
            shutil.rmtree(stage)
    return name


def verify(folder):
    manifest = json.loads((folder / "release.json").read_text(encoding="utf-8"))
    entry, module, hashes = manifest["entry"], manifest["module"], manifest["files"]
    if manifest["schema"] != 1 or entry != "studio.html" or not MODULE.fullmatch(module):
        raise ValueError("Invalid web release manifest.")
    if entry not in hashes or module not in hashes:
        raise ValueError("Release entry or module is missing from the manifest.")
    example = re.compile(r"example_images/[a-zA-Z0-9_-]+\.jpg")
    for name, expected in hashes.items():
        if name not in (entry, module) and not example.fullmatch(name):
            raise ValueError("Unexpected release path: " + name)
        if sha((folder / name).read_bytes()) != expected:
            raise ValueError("Release digest mismatch: " + name)
    if module != "studio-app." + hashes[module] + ".mjs":
        raise ValueError("The Javascript URL does not match its content digest.")
    tag = f'<script type="module" src="/{module}"></script>'.encode()
    if (folder / entry).read_bytes().count(tag) != 1:
        raise ValueError("HTML does not point to the verified module.")
    return module


def verify_source(folder):
    """Compare the exact candidate inventory against a fresh canonical build."""
    folder = Path(folder).absolute()
    if folder.is_symlink() or (hasattr(folder, "is_junction") and folder.is_junction()) or not folder.is_dir():
        raise ValueError("Candidate must be a real directory.")
    def inventory(root):
        files = {}
        for item in root.rglob("*"):
            if item.is_symlink() or (hasattr(item, "is_junction") and item.is_junction()):
                raise ValueError("Redirected candidate entry: " + str(item))
            if item.is_file():
                files[item.relative_to(root).as_posix()] = sha(item.read_bytes())
        return files
    candidate_files = inventory(folder)
    module = verify(folder)
    with tempfile.TemporaryDirectory(prefix="fibo-source-verify-") as tmp:
        rebuilt = Path(tmp) / "web"
        build(ROOT / "frontend", rebuilt)
        if candidate_files != inventory(rebuilt):
            raise ValueError("Candidate does not exactly match the canonical frontend build.")
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("build", "verify-source"))
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    try:
        print(build(ROOT / "frontend", args.directory) if args.operation == "build"
              else verify_source(args.directory))
    except (OSError, ValueError, KeyError, AttributeError, TypeError) as exc:
        parser.exit(1, f"Web release error: {exc}\n")


if __name__ == "__main__":
    main()
