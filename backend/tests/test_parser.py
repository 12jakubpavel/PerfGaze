from pathlib import Path

from perfgaze.core.parser import parse_file
from tests.conftest import make_ndjson


def test_parser_reads_samples(tmp_path: Path) -> None:
    ndjson = tmp_path / "k6.ndjson"
    make_ndjson(ndjson, n_samples=100)
    parsed = parse_file(ndjson)
    assert len(parsed.samples) > 50
    assert "http_req_duration" in parsed.metric_definitions
    assert parsed.end_time >= parsed.start_time
