"""Metric, endpoint, and section statistic models."""

from __future__ import annotations

from pydantic import BaseModel, Field, model_validator


class MetricStats(BaseModel):
    """Aggregated statistics for a single metric (e.g. http_req_duration)."""

    name: str
    count: int = 0
    avg: float = 0.0
    min: float = 0.0
    max: float = 0.0
    p50: float = 0.0
    p90: float = 0.0
    p95: float = 0.0
    p99: float = 0.0


class EndpointStats(BaseModel):
    """Per-endpoint aggregated statistics."""

    url: str
    method: str = "GET"
    section: str = "other"  # pages | api | assets | other
    count: int = 0
    error_count: int = 0
    error_rate: float = 0.0
    avg_duration_ms: float = 0.0
    p50_ms: float = 0.0
    p95_ms: float = 0.0
    p99_ms: float = 0.0
    min_ms: float = 0.0
    max_ms: float = 0.0
    avg_size_bytes: float = 0.0
    status_codes: dict[str, int] = Field(default_factory=dict)


class SectionStats(BaseModel):
    """Aggregated stats grouped by section (pages/api/assets/other)."""

    section: str
    request_count: int = 0
    error_count: int = 0
    error_rate: float = 0.0
    duration: MetricStats = Field(default_factory=lambda: MetricStats(name="http_req_duration"))
    avg_size_bytes: float = 0.0
    throughput_rps: float = 0.0


class ThresholdResult(BaseModel):
    """Status of a single k6 threshold."""

    metric: str
    expression: str
    passed: bool
    actual_value: float | None = None


class TimeSeriesPoint(BaseModel):
    """Single point in a time-series chart."""

    t: float  # seconds since test start
    value: float


class TimeSeries(BaseModel):
    """A named time-series."""

    name: str
    points: list[TimeSeriesPoint] = Field(default_factory=list)


class SlowestRequest(BaseModel):
    """An individual outlier request worth surfacing in the report."""

    timestamp: float
    url: str
    method: str
    status: int
    duration_ms: float
    size_bytes: int = 0
    section: str = "other"


class CustomMetric(BaseModel):
    """A user-defined metric loaded from an external JSON file.

    JSON file format (version 1)::

        {
          "version": 1,
          "metrics": [
            {
              "name": "Homepage Load Time",
              "value": 1230,
              "unit": "ms",
              "description": "Time to interactive after deploy",
              "tags": {"env": "staging"}
            },
            {
              "name": "Checkout Page Load",
              "samples": [980, 1050, 1230, 970, ...],
              "unit": "ms"
            }
          ]
        }

    Use ``value`` for a single pre-aggregated number.
    Use ``samples`` for a list of raw measurements — statistics (avg, min, max,
    p50/p90/p95/p99) are computed automatically and stored in ``stats``.
    Raw samples are **not** written to the output.

    Only ``name`` and at least one of ``value`` / ``samples`` are required.
    """

    name: str
    value: float | None = None
    unit: str | None = None
    description: str | None = None
    tags: dict[str, str] = Field(default_factory=dict)
    stats: MetricStats | None = None  # populated automatically from samples

    @model_validator(mode="before")
    @classmethod
    def _aggregate_samples(cls, data: object) -> object:
        if not isinstance(data, dict):
            return data
        samples_raw = data.pop("samples", None)
        if not samples_raw:
            return data
        try:
            vals = sorted(float(v) for v in samples_raw)
        except (TypeError, ValueError):
            return data
        if not vals:
            return data

        def _pct(pct: float) -> float:
            if len(vals) == 1:
                return vals[0]
            k = (len(vals) - 1) * (pct / 100.0)
            f = int(k)
            c = min(f + 1, len(vals) - 1)
            return vals[f] if f == c else vals[f] + (vals[c] - vals[f]) * (k - f)

        name = data.get("name", "")
        data["stats"] = {
            "name": name,
            "count": len(vals),
            "avg": sum(vals) / len(vals),
            "min": vals[0],
            "max": vals[-1],
            "p50": _pct(50),
            "p90": _pct(90),
            "p95": _pct(95),
            "p99": _pct(99),
        }
        if data.get("value") is None:
            data["value"] = data["stats"]["avg"]
        return data
