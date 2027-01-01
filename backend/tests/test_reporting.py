from pathlib import Path

from perfgaze.core.aggregator import aggregate
from perfgaze.core.categorizer import Categorizer
from perfgaze.core.parser import parse_file
from perfgaze.reporting.html_generator import render
from perfgaze.reporting.markdown_exporter import render_run_markdown
from tests.conftest import make_ndjson


def test_html_renders_fallback(tmp_path: Path) -> None:
    ndjson = tmp_path / "k6.ndjson"
    make_ndjson(ndjson, n_samples=100)
    summary = aggregate(parse_file(ndjson), Categorizer.from_config({}), run_id="t1")
    bundle = render(summary)
    assert bundle.html.startswith("<!DOCTYPE html>") or "<!DOCTYPE html>" in bundle.html
    assert "perfgaze-data" in bundle.html


def test_markdown_renders(tmp_path: Path) -> None:
    ndjson = tmp_path / "k6.ndjson"
    make_ndjson(ndjson, n_samples=100)
    summary = aggregate(parse_file(ndjson), Categorizer.from_config({}), run_id="t1")
    md = render_run_markdown(summary)
    assert "perfgaze report" in md
    assert "| Section |" in md
