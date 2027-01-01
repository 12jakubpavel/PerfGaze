"""`perfgaze compare` — diff two runs."""

from __future__ import annotations

import sys
import tempfile
import webbrowser
from pathlib import Path
from typing import Optional

import orjson
import typer
from rich.console import Console

from perfgaze.core.differ import diff as do_diff
from perfgaze.models.run import RunSummary
from perfgaze.reporting.html_generator import render_diff
from perfgaze.reporting.markdown_exporter import render_diff_markdown
from perfgaze.storage import filesystem as fs
from perfgaze.storage.filesystem import _default_root

console = Console()


def _load(ref: str, root: Path) -> RunSummary:
    p = Path(ref)
    if p.is_file() and p.suffix == ".json":
        return RunSummary.model_validate(orjson.loads(p.read_bytes()))
    if p.is_dir():
        return fs.load_summary(p)
    found = fs.find_run(ref, root=root)
    if not found:
        raise typer.BadParameter(f"Run not found: {ref}")
    return fs.load_summary(found)


def compare(
    baseline: str = typer.Argument(..., help="Baseline run id, directory, or aggregates.json."),
    current: str = typer.Argument(..., help="Current run id, directory, or aggregates.json."),
    format: str = typer.Option("html", "--format", "-f", help="html | markdown | json"),
    output: Optional[Path] = typer.Option(None, "--output", "-o", help="Write to file."),
    no_open: bool = typer.Option(True, "--no-open", help="Don't open the browser (default)."),
    open_browser: bool = typer.Option(False, "--open", help="Open the report in the browser."),
    regression_threshold: float = typer.Option(5.0, "--regression-threshold"),
    fail_on: Optional[str] = typer.Option(None, "--fail-on", help="'regression' to exit 1."),
    dir: Optional[Path] = typer.Option(
        None, "--dir", "-d",
        help="Perfgaze data directory (default: ./perfgaze/ or PERFGAZE_HOME).",
    ),
) -> None:
    root = Path(dir) if dir else _default_root()
    b = _load(baseline, root=root)
    c = _load(current, root=root)
    dr = do_diff(b, c, regression_pct=regression_threshold)

    fmt = format.lower()
    if fmt == "markdown":
        text = render_diff_markdown(b, c, dr)
        if output:
            output.write_text(text, encoding="utf-8")
            console.print(f"[green]✓[/green] wrote {output}")
        else:
            sys.stdout.write(text)
    elif fmt == "json":
        payload = {
            "baseline_id": dr.baseline_id,
            "current_id": dr.current_id,
            "overall_status": dr.overall_status,
            "metrics": [m.__dict__ for m in dr.summary_metrics],
            "endpoints": [e.__dict__ for e in dr.endpoint_diffs],
            "thresholds": dr.thresholds.__dict__,
            "stage_warning": dr.stage_warning,
        }
        text = orjson.dumps(payload, option=orjson.OPT_INDENT_2).decode("utf-8")
        if output:
            output.write_text(text, encoding="utf-8")
        else:
            sys.stdout.write(text + "\n")
    else:  # html
        payload = {
            "overall_status": dr.overall_status,
            "metrics": [m.__dict__ for m in dr.summary_metrics],
            "endpoints": [e.__dict__ for e in dr.endpoint_diffs],
            "thresholds": dr.thresholds.__dict__,
            "stage_warning": dr.stage_warning,
        }
        bundle = render_diff(b, c, payload)
        target = output or Path(tempfile.mkstemp(prefix="perfgaze-diff-", suffix=".html")[1])
        target.write_text(bundle.html, encoding="utf-8")
        console.print(f"[green]✓ Diff report:[/green] {target}")
        if open_browser:
            try:
                webbrowser.open(Path(target).resolve().as_uri())
            except Exception:
                pass

    if fail_on == "regression" and dr.overall_status == "regressed":
        raise typer.Exit(1)
