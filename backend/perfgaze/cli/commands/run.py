"""`perfgaze run` — run k6 and produce a report."""

from __future__ import annotations

import os
import re
import sys
import tempfile
import webbrowser
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import orjson
import typer
from rich.console import Console

from perfgaze.core.aggregator import aggregate, aggregate_from_file
from perfgaze.core.categorizer import Categorizer
from perfgaze.core.differ import diff as do_diff
from perfgaze.core.runner import K6NotFoundError, run_k6
from perfgaze.models.config import PerfgazeConfig
from perfgaze.models.metric import CustomMetric, ThresholdResult
from perfgaze.reporting.html_generator import render
from perfgaze.reporting.markdown_exporter import render_diff_markdown, render_run_markdown
from perfgaze.storage import filesystem as fs
from perfgaze.storage import index as idx
from perfgaze.storage.filesystem import _default_root

console = Console()


def _extract_thresholds_from_stdout(stdout: str) -> list[ThresholdResult]:
    """Best-effort parse of k6's '✓ http_req_duration p(95)<500' style summary lines."""
    out: list[ThresholdResult] = []
    for line in stdout.splitlines():
        m = re.search(r"([✓✗])\s+([\w_]+(?:\{[^}]+\})?)\s+(.+)$", line.strip())
        if not m:
            continue
        ok = m.group(1) == "✓"
        metric = m.group(2)
        expr = m.group(3)
        out.append(ThresholdResult(metric=metric, expression=f"{metric} {expr}", passed=ok))
    return out


def run(
    script: Optional[Path] = typer.Argument(None, help="k6 script (omit when using --from-json)."),
    name: Optional[str] = typer.Option(None, "--name", "-n", help="Human-readable run name."),
    from_json: Optional[Path] = typer.Option(
        None,
        "--from-json",
        exists=True,
        dir_okay=False,
        readable=True,
        help="Use an existing k6 NDJSON output file instead of running k6.",
    ),
    baseline: Optional[str] = typer.Option(
        None, "--baseline", help="Baseline run id (or path) for regression gating."
    ),
    fail_on: Optional[str] = typer.Option(
        None,
        "--fail-on",
        help="Gate: 'regression' to exit 1 on regression vs baseline.",
    ),
    regression_threshold: float = typer.Option(
        5.0, "--regression-threshold", help="Percent change considered a regression."
    ),
    output_html: Optional[Path] = typer.Option(
        None, "--output-html", help="Also write the HTML report here."
    ),
    output_md: Optional[Path] = typer.Option(
        None, "--output-md", help="Write a markdown summary suitable for PR comments."
    ),
    quiet: bool = typer.Option(False, "--quiet", "-q", help="Suppress progress output (CI mode)."),
    no_open: bool = typer.Option(False, "--no-open", help="Don't open the browser."),
    no_history: bool = typer.Option(False, "--no-history", help="Don't store the run."),
    output_dir: Optional[Path] = typer.Option(
        None,
        "--output-dir",
        "-O",
        help="Root directory for run data (default: ./perfgaze/ in the current folder; override with PERFGAZE_HOME).",
    ),
    k6_arg: list[str] = typer.Option(
        [], "--k6-arg", help="Extra args forwarded to k6 (repeatable)."
    ),
    custom_metrics: Optional[Path] = typer.Option(
        None,
        "--custom-metrics",
        exists=True,
        dir_okay=False,
        readable=True,
        help="Path to a JSON file with additional user-defined metrics (see docs for format).",
    ),
) -> None:
    if script is None and from_json is None:
        console.print("[red]Error:[/red] provide a k6 script or --from-json <file>.")
        raise typer.Exit(1)
    if script is not None and from_json is not None:
        console.print("[red]Error:[/red] --from-json cannot be used together with a script argument.")
        raise typer.Exit(1)

    cfg = PerfgazeConfig.find_and_load((script or from_json).parent)  # type: ignore[union-attr]
    output_root = Path(output_dir) if output_dir else _default_root()

    with tempfile.TemporaryDirectory(prefix="perfgaze-") as tmp:
        if from_json is not None:
            # Use the provided NDJSON file directly — skip k6 execution.
            ndjson_path = from_json
            k6_options: dict = {}
            script_snippet = ""
            thresholds: list[ThresholdResult] = []
            if not quiet:
                console.print(f"[bold]Loading existing NDJSON:[/bold] {from_json}")
        else:
            ndjson_path = Path(tmp) / "k6.ndjson"
            if not quiet:
                console.print(f"[bold]Running k6:[/bold] {script}")
            try:
                result = run_k6(
                    script, ndjson_path, extra_args=k6_arg, console=console, quiet=quiet
                )
            except K6NotFoundError as e:
                console.print(f"[red]{e}[/red]")
                raise typer.Exit(2) from e

            if not ndjson_path.exists() or ndjson_path.stat().st_size == 0:
                console.print("[red]k6 produced no JSON output.[/red]")
                console.print(result.stderr)
                raise typer.Exit(result.returncode or 1)

            # k6 options — we read the script text for `stages: [...]` and `thresholds: {...}`.
            k6_options = _extract_k6_options(script)
            script_snippet = script.read_text(encoding="utf-8", errors="ignore")[:32000]
            thresholds = _extract_thresholds_from_stdout(result.stdout)

        if not quiet:
            console.print("[dim]Parsing and aggregating NDJSON (streaming)…[/dim]")
        categorizer = Categorizer.from_config(cfg.sections)

        # Generate run_id; directory is created only when history is saved.
        run_id = datetime.now(tz=timezone.utc).strftime("%Y%m%d-%H%M%S")
        run_dir: Path | None = None

        staged_custom = _load_custom_metrics(custom_metrics, console) if custom_metrics else {}

        _run_name = name or (script.name if script else from_json.name)  # type: ignore[union-attr]
        _script_path = str(script) if script else str(from_json)

        summary, point_count = aggregate_from_file(
            ndjson_path,
            categorizer,
            k6_options=k6_options,
            script_path=_script_path,
            script_snippet=script_snippet,
            run_name=_run_name,
            run_id=run_id,
            thresholds=thresholds,
        )
        if not quiet:
            console.print(f"[dim]Aggregated {point_count:,} samples.[/dim]")

        if staged_custom:
            _apply_custom_metrics(staged_custom, summary)

        diff_payload = None
        baseline_summary = None
        if baseline:
            baseline_summary = _load_baseline(baseline, root=output_root)
            if baseline_summary is not None:
                dr = do_diff(baseline_summary, summary, regression_pct=regression_threshold)
                diff_payload = {
                    "overall_status": dr.overall_status,
                    "metrics": [m.__dict__ for m in dr.summary_metrics],
                    "endpoints": [e.__dict__ for e in dr.endpoint_diffs],
                    "thresholds": dr.thresholds.__dict__,
                    "stage_warning": dr.stage_warning,
                }

        if not no_history:
            run_id, run_dir = fs.new_run_dir(run_id=run_id, root=output_root)
            fs.write_metadata(run_dir, summary.metadata)
            fs.write_summary(run_dir, summary)
            fs.write_script_snapshot(run_dir, script)  # None is handled inside
            if from_json is None:
                fs.write_raw_ndjson(run_dir, ndjson_path)
            idx.rebuild_index(root=output_root)

        bundle = render(summary, diff_payload=diff_payload)
        if not no_history and run_dir is not None:
            report_path = fs.write_report(run_dir, bundle.html)
        else:
            report_path = Path(tempfile.mkstemp(prefix="perfgaze-", suffix=".html")[1])
            report_path.write_text(bundle.html, encoding="utf-8")

        if output_html:
            output_html.parent.mkdir(parents=True, exist_ok=True)
            output_html.write_text(bundle.html, encoding="utf-8")

        if output_md:
            output_md.parent.mkdir(parents=True, exist_ok=True)
            if baseline_summary is not None and diff_payload is not None:
                dr = do_diff(baseline_summary, summary, regression_pct=regression_threshold)
                output_md.write_text(render_diff_markdown(baseline_summary, summary, dr), encoding="utf-8")
            else:
                output_md.write_text(render_run_markdown(summary), encoding="utf-8")

        if quiet:
            sys.stdout.write(
                orjson.dumps(
                    {
                        "run_id": summary.metadata.id,
                        "report": str(report_path),
                        "total_requests": summary.metadata.total_requests,
                        "error_rate": summary.metadata.error_rate,
                        "thresholds_passed": summary.metadata.thresholds_passed,
                        "diff_status": diff_payload.get("overall_status") if diff_payload else None,
                    }
                ).decode()
                + "\n"
            )
        else:
            if bundle.fallback_used:
                console.print(
                    "[yellow]Note:[/yellow] using fallback HTML (frontend bundle missing). "
                    "See 'Build the report UI' in README.md."
                )
            console.print(f"[green]✓ Report:[/green] {report_path}")

        # Gate CI exit code
        if fail_on == "regression" and diff_payload and diff_payload["overall_status"] == "regressed":
            if not quiet:
                console.print("[red]Regression detected vs baseline.[/red]")
            raise typer.Exit(1)
        if fail_on == "regression" and not summary.metadata.thresholds_passed:
            if not quiet:
                console.print("[red]Thresholds failed.[/red]")
            raise typer.Exit(1)

        # Open browser
        if cfg.open_browser and not no_open and not quiet and not os.environ.get("CI"):
            try:
                webbrowser.open(report_path.as_uri())
            except Exception:
                pass


def _load_custom_metrics(
    path: Path, console: Console
) -> dict[str | int | None, list[CustomMetric]]:
    """Load user-defined metrics from a JSON file, grouped by target stage.

    Expected format::

        {
          "version": 1,
          "metrics": [
            {"name": "Overall Metric",  "value": 1230, "unit": "ms"},
            {"name": "Ramp-up Metric",  "samples": [...], "unit": "ms", "stage": "ramp-up"},
            {"name": "Steady Metric",   "samples": [...], "unit": "ms", "stage": 1}
          ]
        }

    The ``stage`` field controls placement:
    - absent / null  → ``overall``
    - string         → stage matched by ``stage_name``
    - integer        → stage matched by ``stage_index``
    """
    try:
        data = orjson.loads(path.read_bytes())
    except Exception as exc:
        console.print(f"[yellow]Warning:[/yellow] Could not read custom metrics file: {exc}")
        return {}

    raw_list = data.get("metrics") if isinstance(data, dict) else None
    if not isinstance(raw_list, list):
        console.print(
            "[yellow]Warning:[/yellow] Custom metrics file must contain a top-level"
            " 'metrics' list — skipping."
        )
        return {}

    result: dict[str | int | None, list[CustomMetric]] = {}
    for i, item in enumerate(raw_list):
        if not isinstance(item, dict):
            console.print(f"[yellow]Warning:[/yellow] Skipping custom metric #{i + 1}: not a dict")
            continue
        item = dict(item)  # copy — we'll pop 'stage'
        stage_ref: str | int | None = item.pop("stage", None)
        # Accept "0", "1" as integer stage indices for convenience
        if isinstance(stage_ref, str) and stage_ref.lstrip("-").isdigit():
            stage_ref = int(stage_ref)
        try:
            metric = CustomMetric.model_validate(item)
        except Exception as exc:
            console.print(
                f"[yellow]Warning:[/yellow] Skipping custom metric #{i + 1}: {exc}"
            )
            continue
        result.setdefault(stage_ref, []).append(metric)
    return result


def _apply_custom_metrics(
    staged: dict[str | int | None, list[CustomMetric]],
    summary: "RunSummary",
) -> None:
    """Distribute custom metrics into the correct StageAggregate."""
    from perfgaze.models.run import RunSummary  # local to avoid circular import at module level

    summary.overall.custom_metrics = staged.get(None, [])
    for sa in summary.per_stage:
        by_name = staged.get(sa.stage_name, [])
        by_index = staged.get(sa.stage_index, [])
        sa.custom_metrics = by_name + by_index


def _load_baseline(ref: str, root: Path | None = None):
    """Load a baseline RunSummary from a run id, run directory, or JSON path."""
    p = Path(ref)
    if p.is_file() and p.suffix == ".json":
        data = orjson.loads(p.read_bytes())
        from perfgaze.models.run import RunSummary

        return RunSummary.model_validate(data)
    if p.is_dir():
        return fs.load_summary(p)
    found = fs.find_run(ref, root=root)
    if found:
        return fs.load_summary(found)
    console.print(f"[yellow]Baseline not found:[/yellow] {ref}")
    return None


_STAGES_RE = re.compile(r"stages\s*:\s*\[(.*?)\]", re.DOTALL)
_STAGE_ITEM_RE = re.compile(
    r"\{\s*duration\s*:\s*['\"]([^'\"]+)['\"]\s*,\s*target\s*:\s*(\d+)\s*\}"
)
_THRESHOLDS_RE = re.compile(r"thresholds\s*:\s*\{(.*?)\}", re.DOTALL)


def _extract_k6_options(script: Path) -> dict:
    """Light-weight extraction of stages/thresholds from a k6 JS script.

    Not a full JS parser — best-effort regex sufficient for the common case.
    """
    text = script.read_text(encoding="utf-8", errors="ignore")
    options: dict = {}

    m = _STAGES_RE.search(text)
    if m:
        stages = []
        for sm in _STAGE_ITEM_RE.finditer(m.group(1)):
            stages.append({"duration": sm.group(1), "target": int(sm.group(2))})
        if stages:
            options["stages"] = stages

    tm = _THRESHOLDS_RE.search(text)
    if tm:
        options["thresholds_raw"] = tm.group(1).strip()

    return options
