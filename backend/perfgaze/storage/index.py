"""Top-level runs index — searchable list of all runs."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

import orjson

from perfgaze.models.run import RunMetadata
from perfgaze.storage.filesystem import load_metadata, runs_root


def index_path(root: Path | None = None) -> Path:
    return runs_root(root) / "index.json"


def rebuild_index(root: Path | None = None) -> list[RunMetadata]:
    """Walk runs dir and produce a fresh index."""
    rroot = runs_root(root)
    items: list[RunMetadata] = []
    if rroot.exists():
        for d in sorted(rroot.iterdir()):
            meta_file = d / "metadata.json"
            if d.is_dir() and d.name.startswith("outputs_") and meta_file.exists():
                try:
                    items.append(load_metadata(d))
                except Exception:
                    continue
    ip = index_path(root)
    ip.parent.mkdir(parents=True, exist_ok=True)
    ip.write_bytes(
        orjson.dumps(
            [m.model_dump(mode="json") for m in items], option=orjson.OPT_INDENT_2
        )
    )
    return items


def list_runs(
    root: Path | None = None,
    search: str | None = None,
    only_failed: bool = False,
    since: datetime | None = None,
    until: datetime | None = None,
) -> list[RunMetadata]:
    items = rebuild_index(root)
    out: list[RunMetadata] = []
    for m in items:
        if search:
            haystack = " ".join([m.name, m.id, m.script_path or "", " ".join(m.tags)]).lower()
            if search.lower() not in haystack:
                continue
        if only_failed and m.thresholds_passed:
            continue
        if since and m.created_at < since:
            continue
        if until and m.created_at > until:
            continue
        out.append(m)
    out.sort(key=lambda m: m.created_at, reverse=True)
    return out
