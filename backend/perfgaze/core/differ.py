"""Diff two RunSummary objects."""

from __future__ import annotations

from dataclasses import dataclass

from perfgaze.models.run import RunSummary


@dataclass
class MetricDiff:
    metric: str
    baseline: float
    current: float
    delta_abs: float
    delta_pct: float
    status: str  # "improved" | "regressed" | "stable" | "neutral"


@dataclass
class EndpointDiff:
    url: str
    method: str
    baseline_p95: float
    current_p95: float
    delta_pct: float
    baseline_err: float
    current_err: float
    status: str


@dataclass
class ThresholdDiff:
    newly_broken: list[str]
    newly_fixed: list[str]
    still_broken: list[str]


@dataclass
class DiffResult:
    baseline_id: str
    current_id: str
    summary_metrics: list[MetricDiff]
    endpoint_diffs: list[EndpointDiff]
    thresholds: ThresholdDiff
    stage_warning: str | None
    overall_status: str  # "regressed" | "improved" | "stable"


def _pct(baseline: float, current: float) -> float:
    if baseline == 0:
        return 100.0 if current != 0 else 0.0
    return (current - baseline) / baseline * 100.0


def _status(delta_pct: float, lower_is_better: bool, threshold: float = 5.0) -> str:
    if abs(delta_pct) < threshold:
        return "stable"
    if (delta_pct > 0 and lower_is_better) or (delta_pct < 0 and not lower_is_better):
        return "regressed"
    return "improved"


def diff(baseline: RunSummary, current: RunSummary, regression_pct: float = 5.0) -> DiffResult:
    """Produce a structured diff between two RunSummary objects."""
    b = baseline.overall
    c = current.overall

    metrics: list[MetricDiff] = []

    def _m(name: str, bv: float, cv: float, lower_better: bool = True) -> None:
        d = _pct(bv, cv)
        metrics.append(
            MetricDiff(
                metric=name,
                baseline=bv,
                current=cv,
                delta_abs=cv - bv,
                delta_pct=d,
                status=_status(d, lower_better, regression_pct),
            )
        )

    # Per-section duration p95
    for sec in ("pages", "api", "assets", "other"):
        bs = b.sections.get(sec)
        cs = c.sections.get(sec)
        if bs and cs and (bs.request_count + cs.request_count) > 0:
            _m(f"{sec}.p95_ms", bs.duration.p95, cs.duration.p95, lower_better=True)
            _m(f"{sec}.error_rate", bs.error_rate, cs.error_rate, lower_better=True)

    _m("overall.error_rate", b.error_rate, c.error_rate, lower_better=True)
    _m("overall.throughput_rps", b.throughput_rps, c.throughput_rps, lower_better=False)
    _m("overall.total_requests", b.total_requests, c.total_requests, lower_better=False)

    # Endpoints
    base_by_url = {(e.url, e.method): e for e in b.endpoints}
    endpoint_diffs: list[EndpointDiff] = []
    for ec in c.endpoints:
        eb = base_by_url.get((ec.url, ec.method))
        if not eb:
            continue
        d = _pct(eb.p95_ms, ec.p95_ms)
        endpoint_diffs.append(
            EndpointDiff(
                url=ec.url,
                method=ec.method,
                baseline_p95=eb.p95_ms,
                current_p95=ec.p95_ms,
                delta_pct=d,
                baseline_err=eb.error_rate,
                current_err=ec.error_rate,
                status=_status(d, lower_is_better=True, threshold=regression_pct),
            )
        )
    endpoint_diffs.sort(key=lambda e: e.delta_pct, reverse=True)

    # Thresholds
    b_thr = {t.expression: t for t in baseline.thresholds}
    c_thr = {t.expression: t for t in current.thresholds}
    newly_broken: list[str] = []
    newly_fixed: list[str] = []
    still_broken: list[str] = []
    for k_, ct in c_thr.items():
        bt = b_thr.get(k_)
        if not ct.passed and (bt is None or bt.passed):
            newly_broken.append(k_)
        elif not ct.passed and bt and not bt.passed:
            still_broken.append(k_)
    for k_, bt in b_thr.items():
        ct = c_thr.get(k_)
        if not bt.passed and ct and ct.passed:
            newly_fixed.append(k_)

    # Stage warning
    stage_warning = None
    if len(baseline.stages) != len(current.stages):
        stage_warning = (
            f"These runs have different stage configurations. "
            f"Baseline: {len(baseline.stages)} stage(s). "
            f"Current: {len(current.stages)} stage(s). "
            "Stage-by-stage comparison may be misleading."
        )
    else:
        for bs, cs in zip(baseline.stages, current.stages):
            if abs(bs.duration_s - cs.duration_s) > 1.0 or bs.target_vus != cs.target_vus:
                stage_warning = (
                    "Stages differ between runs (duration or VU target). "
                    "Stage-by-stage comparison may be misleading."
                )
                break

    overall = "stable"
    if any(m.status == "regressed" for m in metrics) or newly_broken:
        overall = "regressed"
    elif any(m.status == "improved" for m in metrics) and not any(m.status == "regressed" for m in metrics):
        overall = "improved"

    return DiffResult(
        baseline_id=baseline.metadata.id,
        current_id=current.metadata.id,
        summary_metrics=metrics,
        endpoint_diffs=endpoint_diffs,
        thresholds=ThresholdDiff(
            newly_broken=newly_broken,
            newly_fixed=newly_fixed,
            still_broken=still_broken,
        ),
        stage_warning=stage_warning,
        overall_status=overall,
    )
