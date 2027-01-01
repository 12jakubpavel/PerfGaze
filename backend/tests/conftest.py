"""Synthetic NDJSON fixture for parser/aggregator tests."""

from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path


def make_ndjson(path: Path, n_samples: int = 500, seed: int = 7) -> Path:
    rnd = random.Random(seed)
    start = datetime.now(tz=timezone.utc)
    lines: list[str] = []
    lines.append(json.dumps({"type": "Metric", "metric": "http_req_duration", "data": {"type": "trend"}}))
    lines.append(json.dumps({"type": "Metric", "metric": "vus", "data": {"type": "gauge"}}))
    lines.append(json.dumps({"type": "Metric", "metric": "iterations", "data": {"type": "counter"}}))

    endpoints = [
        ("https://example.com/", "pages", "GET"),
        ("https://example.com/api/users", "api", "GET"),
        ("https://example.com/api/users", "api", "POST"),
        ("https://example.com/static/app.js", "assets", "GET"),
    ]
    for i in range(n_samples):
        t = (start + timedelta(seconds=i * 0.1)).isoformat().replace("+00:00", "Z")
        url, sec, method = rnd.choice(endpoints)
        dur = rnd.uniform(20, 800)
        status = 200 if rnd.random() > 0.05 else 500
        lines.append(json.dumps({
            "type": "Point",
            "metric": "http_req_duration",
            "data": {"time": t, "value": dur, "tags": {"name": url, "url": url, "method": method, "status": str(status), "type": sec}},
        }))
        if i % 10 == 0:
            lines.append(json.dumps({
                "type": "Point",
                "metric": "vus",
                "data": {"time": t, "value": 1 + (i // 50), "tags": {}},
            }))
        if i % 5 == 0:
            lines.append(json.dumps({
                "type": "Point",
                "metric": "iterations",
                "data": {"time": t, "value": 1, "tags": {}},
            }))

    path.write_text("\n".join(lines), encoding="utf-8")
    return path
