"""Filesystem-based storage for runs under ./perfgaze/ (or PERFGAZE_HOME)."""

from __future__ import annotations

import gzip
import hashlib
import os
import shutil
from datetime import datetime, timezone
from pathlib import Path

import orjson

from perfgaze.models.run import Annotation, RunMetadata, RunSummary


def _default_root() -> Path:
    """Return the perfgaze data root.

    Resolution order:
    1. ``PERFGAZE_HOME`` environment variable
    2. ``perfgaze/`` sub-directory inside the current working directory
    """
    env = os.environ.get("PERFGAZE_HOME")
    if env:
        return Path(env)
    return Path.cwd() / "perfgaze"


def runs_root(root: Path | None = None) -> Path:
    """Return the perfgaze data root that contains all run directories."""
    return root if root is not None else _default_root()


def _next_output_number(root: Path) -> int:
    """Return the next available ``outputs_N`` number inside *root*."""
    if not root.exists():
        return 1
    nums = []
    for p in root.iterdir():
        if p.is_dir() and p.name.startswith("outputs_"):
            try:
                nums.append(int(p.name[len("outputs_"):]))
            except ValueError:
                pass
    return max(nums, default=0) + 1


def new_run_dir(run_id: str | None = None, root: Path | None = None) -> tuple[str, Path]:
    """Create a fresh ``outputs_N`` run directory and return ``(run_id, path)``."""
    if run_id is None:
        run_id = datetime.now(tz=timezone.utc).strftime("%Y%m%d-%H%M%S")
    rroot = runs_root(root)
    n = _next_output_number(rroot)
    run_dir = rroot / f"outputs_{n}"
    run_dir.mkdir(parents=True, exist_ok=True)
    return run_id, run_dir


def write_summary(run_dir: Path, summary: RunSummary) -> Path:
    p = run_dir / "aggregates.json"
    p.write_bytes(orjson.dumps(summary.model_dump(mode="json"), option=orjson.OPT_INDENT_2))
    return p


def write_metadata(run_dir: Path, meta: RunMetadata) -> Path:
    p = run_dir / "metadata.json"
    p.write_bytes(orjson.dumps(meta.model_dump(mode="json"), option=orjson.OPT_INDENT_2))
    return p


def write_script_snapshot(run_dir: Path, script: Path | None) -> str | None:
    if not script or not script.exists():
        return None
    dst = run_dir / "script.js.snapshot"
    dst.write_bytes(script.read_bytes())
    return hashlib.sha256(dst.read_bytes()).hexdigest()


def write_raw_ndjson(run_dir: Path, src: Path, gzip_it: bool = True) -> Path | None:
    if not src.exists():
        return None
    if gzip_it:
        dst = run_dir / "raw.ndjson.gz"
        with src.open("rb") as fin, gzip.open(dst, "wb") as fout:
            shutil.copyfileobj(fin, fout)
        return dst
    dst = run_dir / "raw.ndjson"
    shutil.copy2(src, dst)
    return dst


def write_report(run_dir: Path, html: str) -> Path:
    p = run_dir / "report.html"
    p.write_text(html, encoding="utf-8")
    return p


def load_summary(run_dir: Path) -> RunSummary:
    data = orjson.loads((run_dir / "aggregates.json").read_bytes())
    return RunSummary.model_validate(data)


def load_metadata(run_dir: Path) -> RunMetadata:
    data = orjson.loads((run_dir / "metadata.json").read_bytes())
    return RunMetadata.model_validate(data)


def find_run(run_id: str, root: Path | None = None) -> Path | None:
    """Find a run directory by its run_id (searches ``outputs_*`` metadata)."""
    rroot = runs_root(root)
    if not rroot.exists():
        return None
    # Legacy: exact directory-name match
    exact = rroot / run_id
    if exact.exists():
        return exact
    # Search through outputs_* dirs by stored metadata id
    matches: list[Path] = []
    for d in sorted(rroot.iterdir()):
        if d.is_dir() and d.name.startswith("outputs_"):
            meta_file = d / "metadata.json"
            if meta_file.exists():
                try:
                    meta = load_metadata(d)
                    if meta.id == run_id or meta.id.startswith(run_id):
                        matches.append(d)
                except Exception:
                    pass
    if matches:
        return matches[-1]
    return None


def append_annotation(run_dir: Path, body: str, author: str | None = None) -> None:
    meta = load_metadata(run_dir)
    meta.annotations.append(
        Annotation(timestamp=datetime.now(tz=timezone.utc), author=author, body=body)
    )
    write_metadata(run_dir, meta)
