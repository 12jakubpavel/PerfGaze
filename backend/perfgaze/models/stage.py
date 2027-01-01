"""Stage model — represents a phase of a k6 test (e.g. ramp-up, steady-state)."""

from __future__ import annotations

from pydantic import BaseModel, Field


class Stage(BaseModel):
    """A single k6 stage (segment of the test timeline)."""

    name: str = Field(..., description="Human-readable stage name (e.g. 'ramp-up')")
    index: int = Field(..., description="0-based position in the stage list")
    duration_s: float = Field(..., description="Duration of this stage in seconds")
    target_vus: int = Field(..., description="Target virtual users at end of stage")
    start_s: float = Field(..., description="Start offset from test t=0 in seconds")
    end_s: float = Field(..., description="End offset from test t=0 in seconds")
    exclude_from_aggregates: bool = False
    is_baseline: bool = False

    @property
    def label(self) -> str:
        mins = self.duration_s / 60.0
        return f"{self.name} ({mins:.1f} min → {self.target_vus} VUs)"
