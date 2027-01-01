"""Streaming NDJSON parser for k6 `--out json` output.

k6 NDJSON emits two kinds of lines:

* `{"type":"Metric", "data":{"name":"http_req_duration", ...}, "metric":"http_req_duration"}`
  → schema/definition of a metric.
* `{"type":"Point", "data":{"time":"...", "value":..., "tags":{...}}, "metric":"..."}`
  → a single sample.

We stream these to keep memory flat even for GB-scale runs.
"""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

import orjson

from perfgaze.core.runner import iter_lines


@dataclass
class Sample:
    """One k6 NDJSON point, normalized."""

    metric: str
    time: float  # seconds since unix epoch
    value: float
    tags: dict[str, str] = field(default_factory=dict)


@dataclass
class ParseResult:
    """All samples + metric definitions from an NDJSON file."""

    samples: list[Sample] = field(default_factory=list)
    metric_definitions: dict[str, dict[str, Any]] = field(default_factory=dict)
    start_time: float = 0.0
    end_time: float = 0.0


def _parse_time(t: str | float | int) -> float:
    if isinstance(t, (int, float)):
        return float(t)
    # k6 emits RFC3339 with nanoseconds; truncate to microseconds for fromisoformat.
    s = t.replace("Z", "+00:00")
    if "." in s:
        head, dot_rest = s.split(".", 1)
        # split fractional from tz suffix
        for i, ch in enumerate(dot_rest):
            if ch in "+-":
                frac, tz = dot_rest[:i], dot_rest[i:]
                break
        else:
            frac, tz = dot_rest, ""
        frac = frac[:6]  # microseconds max
        s = f"{head}.{frac}{tz}"
    return datetime.fromisoformat(s).timestamp()


def iter_samples(path: Path) -> Iterator[Sample | dict[str, Any]]:
    """Yield Sample objects for points, and raw dicts for metric definitions.

    Streaming generator — caller controls memory.
    """
    for raw in iter_lines(path):
        line = raw.strip()
        if not line:
            continue
        try:
            obj = orjson.loads(line)
        except orjson.JSONDecodeError:
            continue
        t = obj.get("type")
        data = obj.get("data") or {}
        if t == "Metric":
            yield {"_kind": "metric_def", "metric": obj.get("metric"), **data}
        elif t == "Point":
            metric = obj.get("metric") or data.get("metric") or ""
            time_raw = data.get("time")
            value = data.get("value", 0.0)
            tags = data.get("tags") or {}
            try:
                time_s = _parse_time(time_raw) if time_raw is not None else 0.0
            except (ValueError, TypeError):
                continue
            yield Sample(metric=metric, time=time_s, value=float(value), tags=tags)


def parse_file(path: Path) -> ParseResult:
    """Eagerly parse an NDJSON file into a ParseResult.

    Memory grows with the number of points — use `iter_samples` for huge files
    if streaming aggregation is required.
    """
    result = ParseResult()
    min_t = float("inf")
    max_t = 0.0
    for item in iter_samples(path):
        if isinstance(item, Sample):
            result.samples.append(item)
            if item.time < min_t:
                min_t = item.time
            if item.time > max_t:
                max_t = item.time
        else:
            name = item.get("metric")
            if name:
                result.metric_definitions[name] = item
    result.start_time = 0.0 if min_t == float("inf") else min_t
    result.end_time = max_t
    return result
