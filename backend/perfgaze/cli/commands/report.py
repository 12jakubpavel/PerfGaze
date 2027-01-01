"""`perfgaze report <run-id>` — open or re-render a stored run's HTML report."""

from __future__ import annotations

import webbrowser
from pathlib import Path
from typing import Optional

import typer
from rich.console import Console

from perfgaze.reporting.html_generator import render
from perfgaze.storage import filesystem as fs
from perfgaze.storage.filesystem import _default_root

console = Console()


def report(
    run_id: str = typer.Argument(..., help="Run id (or prefix)."),
    rerender: bool = typer.Option(
        False, "--rerender", help="Rebuild report.html from aggregates.json (useful after an upgrade)."
    ),
    no_open: bool = typer.Option(True, "--no-open", help="Don't open the browser (default). Use --open to open."),
    open_browser: bool = typer.Option(False, "--open", help="Open the report in the browser."),
    dir: Optional[Path] = typer.Option(
        None, "--dir", "-d",
        help="Perfgaze data directory (default: ./perfgaze/ or PERFGAZE_HOME).",
    ),
) -> None:
    root = Path(dir) if dir else _default_root()
    run_dir = fs.find_run(run_id, root=root)
    if not run_dir:
        console.print(f"[red]Run not found:[/red] {run_id}")
        raise typer.Exit(1)

    report_path = run_dir / "report.html"
    if rerender or not report_path.exists():
        summary = fs.load_summary(run_dir)
        bundle = render(summary)
        fs.write_report(run_dir, bundle.html)
        console.print(f"[green]✓ re-rendered[/green] {report_path}")

    console.print(f"[green]Report:[/green] {report_path}")
    if open_browser:
        try:
            webbrowser.open(report_path.resolve().as_uri())
        except Exception:
            pass
