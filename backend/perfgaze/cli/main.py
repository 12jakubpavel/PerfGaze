"""Typer app — `perfgaze` CLI entrypoint."""

from __future__ import annotations

import typer

from perfgaze import __version__
from perfgaze.cli.commands import compare as compare_cmd
from perfgaze.cli.commands import history as history_cmd
from perfgaze.cli.commands import init as init_cmd
from perfgaze.cli.commands import report as report_cmd
from perfgaze.cli.commands import run as run_cmd

app = typer.Typer(
    name="perfgaze",
    help="A modern, premium open-source dashboard for k6 performance test results.",
    no_args_is_help=True,
    rich_markup_mode="rich",
    add_completion=False,
)

app.command("init", help="Scaffold a perfgaze-ready project in the current directory.")(init_cmd.init)
app.command("run", help="Run a k6 script and generate an interactive HTML report.")(run_cmd.run)
app.command("compare", help="Compare two runs (HTML or markdown output).")(compare_cmd.compare)
app.command("history", help="List previous runs stored in ~/.perfgaze/runs/.")(history_cmd.history)
app.command("report", help="Open the HTML report for an existing run.")(report_cmd.report)


def _version_callback(value: bool) -> None:
    if value:
        typer.echo(f"perfgaze {__version__}")
        raise typer.Exit()


@app.callback()
def main(
    version: bool = typer.Option(
        False, "--version", "-V", callback=_version_callback, is_eager=True, help="Show version and exit."
    ),
) -> None:
    """perfgaze — a modern, premium dashboard for k6 results."""
    _ = version  # consumed by callback


if __name__ == "__main__":
    app()
