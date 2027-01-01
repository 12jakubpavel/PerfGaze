from pathlib import Path

from perfgaze.core.aggregator import aggregate
from perfgaze.core.categorizer import Categorizer
from perfgaze.core.parser import parse_file
from tests.conftest import make_ndjson


def test_aggregator_produces_sections(tmp_path: Path) -> None:
    ndjson = tmp_path / "k6.ndjson"
    make_ndjson(ndjson, n_samples=300)
    parsed = parse_file(ndjson)
    cat = Categorizer.from_config({})
    summary = aggregate(
        parsed,
        cat,
        k6_options={"stages": [{"duration": "10s", "target": 10}, {"duration": "10s", "target": 0}]},
        run_id="test",
    )
    assert summary.metadata.total_requests > 0
    # Sections present
    assert "pages" in summary.overall.sections
    assert "api" in summary.overall.sections
    assert "assets" in summary.overall.sections
    # Per-stage matches stage count
    assert len(summary.per_stage) == 2
    # p95 sensible
    api = summary.overall.sections["api"]
    assert api.duration.p95 >= api.duration.p50
