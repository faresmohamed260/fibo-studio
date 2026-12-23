"""Build the model and AI-support part of the managed setup plan."""
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from first_run_flow import Component
from first_run_plan import Artifact


def model_source(row):
    upstream = row["upstream_url"]
    original = urlsplit(upstream)
    if (original.scheme != "https" or original.netloc != "huggingface.co" or
            f"/resolve/{row['revision']}/" not in original.path):
        raise ValueError(f"{row['id']}: expected a revision-pinned Hugging Face model")
    mirror = row.get("mirror_url")
    if mirror is None:
        return upstream
    revision = row.get("mirror_revision", "")
    path = row.get("mirror_path", "")
    parsed = urlsplit(mirror)
    if (not re.fullmatch(r"[0-9a-f]{40}", revision) or
            not re.fullmatch(r"[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*", path) or
            any(part in {".", ".."} for part in path.split("/")) or
            parsed.scheme != "https" or parsed.netloc != "huggingface.co" or
            parsed.path != f"/faresmohamed260/fibo-studio-model-mirror-pilot/resolve/{revision}/{path}" or
            parsed.query or parsed.fragment):
        raise ValueError(f"{row['id']}: expected the exact revision-pinned Studio mirror")
    return mirror


def ai_data_components(model_manifest, support_manifest):
    if model_manifest["policy"].get("required_ai") is not True:
        raise ValueError("First-run Studio setup requires the AI models.")
    components = []
    for row in model_manifest["model_files"]:
        source = model_source(row)
        components.append(Component(
            Artifact(row["id"], source, row["bytes"], row["sha256"], row["bytes"]),
            row["destination"],
        ))
    for row in support_manifest["artifacts"]:
        source = row["source"]
        if (urlsplit(source).hostname != "huggingface.co" or
                f"/resolve/{row['revision']}/" not in urlsplit(source).path):
            raise ValueError(f"{row['id']}: expected a revision-pinned Hugging Face support file")
        components.append(Component(
            Artifact(row["id"], source, row["bytes"], row["sha256"], row["bytes"]),
            row["destination"],
        ))
    return tuple(components)


def load_ai_data_components(docs):
    docs = Path(docs)
    return ai_data_components(
        json.loads((docs / "first-run-model-manifest.json").read_text(encoding="utf-8")),
        json.loads((docs / "first-run-ai-support-manifest.json").read_text(encoding="utf-8")),
    )
