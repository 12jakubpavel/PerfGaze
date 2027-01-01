"""Generate the standalone HTML report.

We pre-build the React app into `perfgaze/_assets/`:
    - report.html         — entrypoint shell with <script id="perfgaze-data"> placeholder
    - assets/main.js      — bundled JS (referenced as ./assets/main.js)
    - assets/main.css     — bundled CSS

`render` returns a self-contained HTML string with:
  * CSS inlined into <style>
  * JS inlined into <script>
  * Data embedded into <script id="perfgaze-data" type="application/json">

If `_assets/` is missing (dev mode without a build), we fall back to a minimal
Jinja2 template so the CLI still produces a usable HTML.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from importlib.resources import files
from pathlib import Path
from typing import Any

import orjson
from jinja2 import Environment, FileSystemLoader, select_autoescape

from perfgaze.models.run import RunSummary

_ASSETS_PKG = "perfgaze._assets"


@dataclass
class HtmlBundle:
    html: str
    fallback_used: bool


def _assets_root() -> Path | None:
    # Direct path relative to this file — works for both editable installs
    # and installed wheels without relying on importlib.resources package lookup.
    p = Path(__file__).parent.parent / "_assets"
    if (p / "report.html").exists():
        return p
    # Fallback: try importlib.resources (installed wheel)
    try:
        root = files(_ASSETS_PKG)
        p2 = Path(str(root))
        if (p2 / "report.html").exists():
            return p2
    except (ModuleNotFoundError, FileNotFoundError):
        pass
    return None


def _embed_data(html: str, payload_json: str) -> str:
    """Inject data payload into the placeholder script tag."""
    marker_open = '<script id="perfgaze-data" type="application/json">'
    marker_close = "</script>"
    if marker_open in html:
        start = html.index(marker_open) + len(marker_open)
        end = html.index(marker_close, start)
        # Escape closing tags inside JSON to avoid breaking the script element.
        safe = payload_json.replace("</", "<\\/")
        return html[:start] + safe + html[end:]
    # No placeholder — inject just before </body>
    safe = payload_json.replace("</", "<\\/")
    tag = f'{marker_open}{safe}{marker_close}'
    return html.replace("</body>", f"{tag}\n</body>")


def _inline_assets(html: str, root: Path) -> str:
    """Inline ./assets/*.js and ./assets/*.css into the HTML."""
    import re

    def _css_repl(match: re.Match[str]) -> str:
        href = match.group(1)
        f = (root / href.lstrip("./")).resolve()
        if not f.exists() or not str(f).startswith(str(root.resolve())):
            return match.group(0)
        content = f.read_text(encoding="utf-8")
        return f"<style>\n{content}\n</style>"

    def _js_repl(match: re.Match[str]) -> str:
        src = match.group(1)
        f = (root / src.lstrip("./")).resolve()
        if not f.exists() or not str(f).startswith(str(root.resolve())):
            return match.group(0)
        content = f.read_text(encoding="utf-8")
        # Use type=module if original did; default to plain script.
        type_attr = ' type="module"' if 'type="module"' in match.group(0) else ""
        return f"<script{type_attr}>\n{content}\n</script>"

    html = re.sub(
        r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+\.css)"[^>]*>',
        _css_repl,
        html,
    )
    html = re.sub(
        r'<script[^>]*src="([^"]+\.js)"[^>]*></script>',
        _js_repl,
        html,
    )
    return html


def _fallback_template() -> str:
    """Minimal Jinja2 template used when the React bundle isn't available."""
    tpl_dir = Path(__file__).parent / "templates"
    env = Environment(
        loader=FileSystemLoader(str(tpl_dir)),
        autoescape=select_autoescape(["html", "xml"]),
    )
    return env.get_template("fallback.html.j2").render()


def render(summary: RunSummary, diff_payload: dict[str, Any] | None = None) -> HtmlBundle:
    """Render a self-contained HTML report from a RunSummary (+ optional diff)."""
    payload: dict[str, Any] = {
        "summary": summary.model_dump(mode="json"),
    }
    if diff_payload is not None:
        payload["diff"] = diff_payload
    payload_json = orjson.dumps(payload).decode("utf-8")

    root = _assets_root()
    if root is not None:
        html = (root / "report.html").read_text(encoding="utf-8")
        html = _inline_assets(html, root)
        html = _embed_data(html, payload_json)
        return HtmlBundle(html=html, fallback_used=False)

    # Fallback
    tpl = _fallback_template()
    html = _embed_data(tpl, payload_json)
    return HtmlBundle(html=html, fallback_used=True)


def render_diff(
    baseline_summary: RunSummary, current_summary: RunSummary, diff_payload: dict[str, Any]
) -> HtmlBundle:
    """Render a diff-focused report (uses current summary as base view)."""
    return render(current_summary, diff_payload={
        **diff_payload,
        "baseline": baseline_summary.model_dump(mode="json"),
    })


# Helper for tests / CLI debug
def write_payload(summary: RunSummary, dst: Path) -> Path:
    dst.write_bytes(orjson.dumps(summary.model_dump(mode="json"), option=orjson.OPT_INDENT_2))
    return dst


__all__ = ["HtmlBundle", "render", "render_diff", "write_payload"]


def _ensure_str(value: object) -> str:  # pragma: no cover — silencer for json import
    return json.dumps(value)
