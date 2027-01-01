"""`.perfgaze.yaml` configuration schema."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, Field


class SectionConfig(BaseModel):
    """Override URL patterns for a section."""

    url_patterns: list[str] = Field(default_factory=list)


class StageConfig(BaseModel):
    """User-defined override of an auto-detected k6 stage."""

    name: str
    from_: str = Field(..., alias="from")
    to: str
    exclude_from_aggregates: bool = False
    is_baseline: bool = False

    model_config = {"populate_by_name": True}


class PerfgazeConfig(BaseModel):
    """Root schema for `.perfgaze.yaml`."""

    output_dir: str = ".perfgaze-results"
    open_browser: bool = False
    sections: dict[str, SectionConfig] = Field(default_factory=dict)
    stages: list[StageConfig] = Field(default_factory=list)
    fail_on_regression_pct: float | None = None

    @classmethod
    def load(cls, path: Path | str) -> "PerfgazeConfig":
        p = Path(path)
        if not p.exists():
            return cls()
        with p.open("r", encoding="utf-8") as f:
            data: dict[str, Any] = yaml.safe_load(f) or {}
        return cls.model_validate(data)

    @classmethod
    def find_and_load(cls, start: Path | str = ".") -> "PerfgazeConfig":
        """Walk up from `start` looking for `.perfgaze.yaml`."""
        cur = Path(start).resolve()
        for directory in [cur, *cur.parents]:
            candidate = directory / ".perfgaze.yaml"
            if candidate.exists():
                return cls.load(candidate)
        return cls()
