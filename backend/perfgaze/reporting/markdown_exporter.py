"""Markdown exporter — produces PR-friendly summaries from RunSummary or diff."""

from __future__ import annotations

from perfgaze.core.differ import DiffResult
from perfgaze.models.run import RunSummary


def _emoji(status: str) -> str:
    return {
        "improved": "🟢",
        "stable": "⚪️",
        "regressed": "🔴",
        "neutral": "⚪️",
    }.get(status, "⚪️")


def _fmt_ms(v: float) -> str:
    if v >= 1000:
        return f"{v / 1000:.2f}s"
    return f"{v:.0f}ms"


def _fmt_pct(v: float) -> str:
    return f"{v:+.1f}%"


def render_run_markdown(summary: RunSummary) -> str:
    """Render a standalone run summary."""
    m = summary.metadata
    o = summary.overall
    lines: list[str] = [
        f"### perfgaze report — {m.name}",
        "",
        f"- **Total requests:** {m.total_requests:,}",
        f"- **Error rate:** {m.error_rate * 100:.2f}%",
        f"- **Throughput:** {o.throughput_rps:.1f} req/s",
        f"- **Duration:** {m.duration_s:.0f}s",
        f"- **Max VUs:** {o.max_vus}",
        "",
        "| Section | Count | p50 | p95 | p99 | Error rate |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for sec_name, sec in o.sections.items():
        if sec.request_count == 0:
            continue
        lines.append(
            f"| {sec_name} | {sec.request_count:,} | {_fmt_ms(sec.duration.p50)} | "
            f"{_fmt_ms(sec.duration.p95)} | {_fmt_ms(sec.duration.p99)} | "
            f"{sec.error_rate * 100:.2f}% |"
        )

    if summary.thresholds:
        lines.append("")
        lines.append("**Thresholds:**")
        for t in summary.thresholds:
            mark = "✅" if t.passed else "❌"
            lines.append(f"- {mark} `{t.expression}`")

    return "\n".join(lines) + "\n"


def render_diff_markdown(
    baseline: RunSummary, current: RunSummary, diff: DiffResult
) -> str:
    """Render a baseline-vs-current diff as PR-ready markdown."""
    head_emoji = _emoji(diff.overall_status)
    lines: list[str] = [
        f"### {head_emoji} perfgaze diff",
        "",
        f"**Baseline:** `{baseline.metadata.name}` ({baseline.metadata.id})  ",
        f"**Current:** `{current.metadata.name}` ({current.metadata.id})  ",
        f"**Status:** **{diff.overall_status.upper()}**",
        "",
        "| Metric | Baseline | Current | Δ | Status |",
        "| --- | ---: | ---: | ---: | :---: |",
    ]
    for m in diff.summary_metrics:
        b = m.baseline
        c = m.current
        if m.metric.endswith("error_rate"):
            bstr, cstr = f"{b * 100:.2f}%", f"{c * 100:.2f}%"
        elif m.metric.endswith("_ms") or "p95" in m.metric or "p50" in m.metric:
            bstr, cstr = _fmt_ms(b), _fmt_ms(c)
        elif "throughput" in m.metric:
            bstr, cstr = f"{b:.1f} rps", f"{c:.1f} rps"
        else:
            bstr, cstr = f"{b:,.0f}", f"{c:,.0f}"
        lines.append(
            f"| `{m.metric}` | {bstr} | {cstr} | {_fmt_pct(m.delta_pct)} | {_emoji(m.status)} |"
        )

    if diff.thresholds.newly_broken:
        lines += ["", "**🔴 Newly broken thresholds:**", *(f"- `{t}`" for t in diff.thresholds.newly_broken)]
    if diff.thresholds.newly_fixed:
        lines += ["", "**🟢 Newly fixed thresholds:**", *(f"- `{t}`" for t in diff.thresholds.newly_fixed)]
    if diff.thresholds.still_broken:
        lines += ["", "**⚠️ Still broken:**", *(f"- `{t}`" for t in diff.thresholds.still_broken)]

    regressed = [e for e in diff.endpoint_diffs if e.status == "regressed"][:10]
    if regressed:
        lines += ["", "**Top regressed endpoints (by p95):**", "", "| Endpoint | Baseline p95 | Current p95 | Δ |", "| --- | ---: | ---: | ---: |"]
        for e in regressed:
            lines.append(
                f"| `{e.method} {e.url}` | {_fmt_ms(e.baseline_p95)} | {_fmt_ms(e.current_p95)} | {_fmt_pct(e.delta_pct)} |"
            )

    if diff.stage_warning:
        lines += ["", f"> ⚠️ {diff.stage_warning}"]

    return "\n".join(lines) + "\n"
