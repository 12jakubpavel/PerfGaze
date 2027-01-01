from pathlib import Path

from perfgaze.core.aggregator import aggregate
from perfgaze.core.categorizer import Categorizer
from perfgaze.core.differ import diff
from perfgaze.core.parser import parse_file
from tests.conftest import make_ndjson


def _make_summary(tmp_path: Path, seed: int):
    ndjson = tmp_path / f"k6-{seed}.ndjson"
    make_ndjson(ndjson, n_samples=200, seed=seed)
    parsed = parse_file(ndjson)
    return aggregate(parsed, Categorizer.from_config({}), run_id=f"r-{seed}")


def test_differ_runs(tmp_path: Path) -> None:
    a = _make_summary(tmp_path, 1)
    b = _make_summary(tmp_path, 2)
    dr = diff(a, b)
    assert dr.baseline_id == "r-1"
    assert dr.current_id == "r-2"
    assert dr.overall_status in {"regressed", "improved", "stable"}
    assert isinstance(dr.summary_metrics, list)
