"""`perfgaze history` — list saved runs."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Optional

import typer
from rich.console import Console
from rich.table import Table

from perfgaze.storage import filesystem as fs
from perfgaze.storage import index as idx
from perfgaze.storage.filesystem import _default_root

console = Console()


def history(
    search: Optional[str] = typer.Option(None, "--search", "-s", help="Free-text search."),
    only_failed: bool = typer.Option(False, "--only-failed", help="Only runs with failed thresholds."),
    limit: int = typer.Option(20, "--limit", "-n", help="Max rows to show."),
    annotate: Optional[str] = typer.Option(None, "--annotate", help="Run id to annotate."),
    note: Optional[str] = typer.Option(None, "--note", help="Annotation body (markdown)."),
    dir: Optional[Path] = typer.Option(
        None, "--dir", "-d",
        help="Perfgaze data directory (default: ./perfgaze/ or PERFGAZE_HOME).",
    ),
) -> None:
    root = Path(dir) if dir else _default_root()
    if annotate and note:
        run_dir = fs.find_run(annotate, root=root)
        if not run_dir:
            console.print(f"[red]Run not found:[/red] {annotate}")
            raise typer.Exit(1)
        fs.append_annotation(run_dir, body=note)
        console.print(f"[green]✓ annotated[/green] {run_dir.name}")
        return

    items = idx.list_runs(root=root, search=search, only_failed=only_failed)[:limit]
    if not items:
        console.print("[dim]No runs found.[/dim]")
        return

    table = Table(show_lines=False, header_style="bold")
    table.add_column("Run id", style="cyan", no_wrap=True)
    table.add_column("Name")
    table.add_column("When", style="dim")
    table.add_column("Reqs", justify="right")
    table.add_column("Err %", justify="right")
    table.add_column("Thresholds")
    for m in items:
        age = _humanize(m.created_at)
        thr = "[green]✓[/green]" if m.thresholds_passed else "[red]✗[/red]"
        table.add_row(
            m.id,
            m.name,
            age,
            f"{m.total_requests:,}",
            f"{m.error_rate * 100:.2f}",
            thr,
        )
    console.print(table)


def _humanize(t: datetime) -> str:
    delta = datetime.now(tz=t.tzinfo) - t
    secs = delta.total_seconds()
    if secs < 60:
        return f"{int(secs)}s ago"
    if secs < 3600:
        return f"{int(secs // 60)}m ago"
    if secs < 86400:
        return f"{int(secs // 3600)}h ago"
    return f"{int(secs // 86400)}d ago"
