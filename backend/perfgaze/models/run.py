"""Top-level Run model and aggregate payload (what gets embedded in the report)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from perfgaze.models.metric import (
    CustomMetric,
    EndpointStats,
    SectionStats,
    SlowestRequest,
    ThresholdResult,
    TimeSeries,
)
from perfgaze.models.stage import Stage


class RunMetadata(BaseModel):
    """Lightweight info about a run (stored in index.json)."""

    id: str
    name: str
    created_at: datetime
    script_path: str | None = None
    script_hash: str | None = None
    duration_s: float = 0.0
    total_requests: int = 0
    error_rate: float = 0.0
    thresholds_passed: bool = True
    tags: list[str] = Field(default_factory=list)
    annotations: list["Annotation"] = Field(default_factory=list)


class Annotation(BaseModel):
    """A markdown note on a run."""

    timestamp: datetime
    author: str | None = None
    body: str


class StageAggregate(BaseModel):
    """All aggregates for one stage (or the overall test)."""

    stage_index: int  # -1 means "overall / all stages"
    stage_name: str
    sections: dict[str, SectionStats] = Field(default_factory=dict)
    endpoints: list[EndpointStats] = Field(default_factory=list)
    slowest: list[SlowestRequest] = Field(default_factory=list)
    time_series: dict[str, TimeSeries] = Field(default_factory=dict)
    total_requests: int = 0
    error_rate: float = 0.0
    avg_vus: float = 0.0
    max_vus: int = 0
    throughput_rps: float = 0.0
    custom_metrics: list[CustomMetric] = Field(default_factory=list)


class RunSummary(BaseModel):
    """The complete payload embedded in the HTML report."""

    metadata: RunMetadata
    stages: list[Stage] = Field(default_factory=list)
    overall: StageAggregate
    per_stage: list[StageAggregate] = Field(default_factory=list)
    thresholds: list[ThresholdResult] = Field(default_factory=list)
    k6_options: dict = Field(default_factory=dict)
    script_snippet: str | None = None


class Run(BaseModel):
    """In-memory bundle that ties metadata + summary together."""

    metadata: RunMetadata
    summary: RunSummary


# Resolve forward ref
RunMetadata.model_rebuild()
