"""`perfgaze init` — scaffold a project."""

from __future__ import annotations

import json
from pathlib import Path

import typer
from rich.console import Console

console = Console()

_EXAMPLE_SCRIPT = """import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 10 },
    { duration: '30s', target: 50 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    'http_req_duration{type:api}': ['p(95)<500'],
    'http_req_failed': ['rate<0.01'],
  },
};

export default function () {
  // Tag requests so perfgaze categorizes them correctly.
  http.get('https://test.k6.io/', { tags: { type: 'pages' } });
  http.get('https://test.k6.io/contacts.php', { tags: { type: 'pages' } });
  http.get('https://test.k6.io/static/img/sa-logo.png', { tags: { type: 'assets' } });
  http.get('https://test.k6.io/news.php', { tags: { type: 'api' } });
  sleep(1);
}
"""

_CONFIG_YAML = """# perfgaze configuration.
# See https://github.com/perfgaze/perfgaze for the full schema.
output_dir: .perfgaze-results
open_browser: false

# Customize how requests are categorized into sections.
sections:
  api:
    url_patterns:
      - "/api/"
      - "/v\\\\d+/"
  pages:
    url_patterns:
      - "^https?://[^/]+/?$"

# Optional stage overrides — if omitted, perfgaze reads them from your k6 script.
# stages:
#   - name: warm-up
#     from: 0s
#     to: 15s
#     exclude_from_aggregates: true
#   - name: steady
#     from: 15s
#     to: 45s
#     is_baseline: true

# fail_on_regression_pct: 15
"""


def _maybe_append_gitignore(target: Path) -> None:
    gi = target / ".gitignore"
    entry = ".perfgaze-results/"
    if not gi.exists():
        gi.write_text(entry + "\n", encoding="utf-8")
        return
    existing = gi.read_text(encoding="utf-8")
    if entry not in existing:
        with gi.open("a", encoding="utf-8") as f:
            f.write(("\n" if not existing.endswith("\n") else "") + entry + "\n")


def _maybe_update_package_json(target: Path) -> bool:
    pj = target / "package.json"
    if not pj.exists():
        return False
    try:
        data = json.loads(pj.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return False
    scripts = data.setdefault("scripts", {})
    if "perf" not in scripts:
        scripts["perf"] = "perfgaze run perf-tests/example.js"
    if "perf:ci" not in scripts:
        scripts["perf:ci"] = "perfgaze run perf-tests/example.js --quiet --output-md summary.md"
    pj.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return True


def init(
    directory: Path = typer.Argument(Path("."), help="Project directory."),
    force: bool = typer.Option(False, "--force", "-f", help="Overwrite existing files."),
) -> None:
    target = directory.resolve()
    target.mkdir(parents=True, exist_ok=True)

    cfg = target / ".perfgaze.yaml"
    perf_dir = target / "perf-tests"
    perf_dir.mkdir(exist_ok=True)
    example = perf_dir / "example.js"

    if cfg.exists() and not force:
        console.print(f"[yellow]exists[/yellow] {cfg.relative_to(target)} (use --force to overwrite)")
    else:
        cfg.write_text(_CONFIG_YAML, encoding="utf-8")
        console.print(f"[green]✓ created[/green] {cfg.relative_to(target)}")

    if example.exists() and not force:
        console.print(f"[yellow]exists[/yellow] {example.relative_to(target)}")
    else:
        example.write_text(_EXAMPLE_SCRIPT, encoding="utf-8")
        console.print(f"[green]✓ created[/green] {example.relative_to(target)}")

    _maybe_append_gitignore(target)
    console.print("[green]✓ updated[/green] .gitignore")

    if _maybe_update_package_json(target):
        console.print("[green]✓ updated[/green] package.json (added perf, perf:ci scripts)")

    console.print()
    console.print("[bold]Next:[/bold] [cyan]perfgaze run perf-tests/example.js[/cyan]")
