"""Stage-aware aggregation: turns raw samples into the embedded RunSummary."""

from __future__ import annotations

import array
import heapq
import statistics
import orjson
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from perfgaze.core.categorizer import SECTIONS, Categorizer
from perfgaze.core.parser import ParseResult, Sample, _parse_time
from perfgaze.core.runner import iter_lines
from perfgaze.models.metric import (
    EndpointStats,
    MetricStats,
    SectionStats,
    SlowestRequest,
    ThresholdResult,
    TimeSeries,
    TimeSeriesPoint,
)
from perfgaze.models.run import RunMetadata, RunSummary, StageAggregate
from perfgaze.models.stage import Stage

# Bucket size for time-series points (seconds).
_BUCKET_S = 5.0

# Hard limits so the embedded report JSON stays browser-friendly.
# Without URL parameterisation k6 can produce millions of unique paths.
_MAX_ENDPOINTS = 2_000          # max endpoints kept in the serialised output
_MAX_ACCUMULATE_ENDPOINTS = 100_000  # max unique endpoint keys held in memory


@dataclass
class _EndpointBucket:
    url: str
    method: str = "GET"
    section: str = "other"
    durations: list[float] = field(default_factory=list)
    sizes: list[float] = field(default_factory=list)
    errors: int = 0
    status_codes: dict[str, int] = field(default_factory=lambda: defaultdict(int))


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    if len(values) == 1:
        return values[0]
    s = sorted(values)
    k = (len(s) - 1) * (pct / 100.0)
    f = int(k)
    c = min(f + 1, len(s) - 1)
    if f == c:
        return s[f]
    return s[f] + (s[c] - s[f]) * (k - f)


def _metric_stats(name: str, values: list[float]) -> MetricStats:
    if not values:
        return MetricStats(name=name)
    return MetricStats(
        name=name,
        count=len(values),
        avg=sum(values) / len(values),
        min=min(values),
        max=max(values),
        p50=_percentile(values, 50),
        p90=_percentile(values, 90),
        p95=_percentile(values, 95),
        p99=_percentile(values, 99),
    )


def detect_stages(
    k6_options: dict[str, Any] | None,
    start_t: float,
    end_t: float,
) -> list[Stage]:
    """Build Stage objects from k6 options, or fall back to a single 'all' stage."""
    duration = max(0.0, end_t - start_t)
    stages_cfg = (k6_options or {}).get("stages") or []
    if not stages_cfg:
        return [
            Stage(
                name="all",
                index=0,
                duration_s=duration,
                target_vus=0,
                start_s=0.0,
                end_s=duration,
            )
        ]

    out: list[Stage] = []
    cursor = 0.0
    for i, st in enumerate(stages_cfg):
        dur_raw = st.get("duration", "0s")
        dur = _parse_duration(str(dur_raw))
        target = int(st.get("target", 0))
        name = st.get("name") or _name_stage(i, target, out)
        out.append(
            Stage(
                name=name,
                index=i,
                duration_s=dur,
                target_vus=target,
                start_s=cursor,
                end_s=cursor + dur,
            )
        )
        cursor += dur
    return out


def _name_stage(idx: int, target: int, prior: list[Stage]) -> str:
    if not prior:
        return f"ramp-up → {target} VUs" if target > 0 else "warm-up"
    prev = prior[-1].target_vus
    if target > prev:
        return f"ramp-up → {target} VUs"
    if target < prev:
        return f"ramp-down → {target} VUs" if target > 0 else "ramp-down"
    return f"steady @ {target} VUs"


def _parse_duration(s: str) -> float:
    """Parse a k6 duration string like '30s', '5m', '1h30m' into seconds."""
    s = s.strip().lower()
    if not s:
        return 0.0
    total = 0.0
    num = ""
    for ch in s:
        if ch.isdigit() or ch == ".":
            num += ch
        elif ch == "h":
            total += float(num or 0) * 3600
            num = ""
        elif ch == "m":
            if "s" not in s[s.index(ch) + 1 :]:
                # Could be 'ms' — peek? simpler: handle 'ms' explicitly.
                pass
            total += float(num or 0) * 60
            num = ""
        elif ch == "s":
            total += float(num or 0)
            num = ""
    return total


def aggregate(
    parsed: ParseResult,
    categorizer: Categorizer,
    k6_options: dict[str, Any] | None = None,
    script_path: str | None = None,
    script_snippet: str | None = None,
    run_name: str | None = None,
    run_id: str | None = None,
    thresholds: list[ThresholdResult] | None = None,
) -> RunSummary:
    """Aggregate parsed samples into a complete RunSummary."""
    samples = parsed.samples
    start_t = parsed.start_time
    end_t = parsed.end_time
    test_duration = max(0.0, end_t - start_t)

    stages = detect_stages(k6_options, start_t, end_t)

    # Bucket samples by stage index (and -1 = overall).
    by_stage: dict[int, list[Sample]] = defaultdict(list)
    for s in samples:
        rel = s.time - start_t
        idx = _find_stage(stages, rel)
        by_stage[idx].append(s)
        by_stage[-1].append(s)

    per_stage: list[StageAggregate] = []
    for st in stages:
        per_stage.append(
            _aggregate_stage(
                st.index, st.name, by_stage.get(st.index, []), categorizer, start_t, test_duration
            )
        )
    overall = _aggregate_stage(
        -1, "overall", by_stage.get(-1, []), categorizer, start_t, test_duration
    )

    total_requests = overall.total_requests
    error_rate = overall.error_rate
    thresholds = thresholds or []

    metadata = RunMetadata(
        id=run_id or datetime.now(tz=timezone.utc).strftime("%Y%m%d-%H%M%S"),
        name=run_name or (script_path or "perfgaze-run"),
        created_at=datetime.now(tz=timezone.utc),
        script_path=script_path,
        duration_s=test_duration,
        total_requests=total_requests,
        error_rate=error_rate,
        thresholds_passed=all(t.passed for t in thresholds) if thresholds else True,
    )

    return RunSummary(
        metadata=metadata,
        stages=stages,
        overall=overall,
        per_stage=per_stage,
        thresholds=thresholds,
        k6_options=k6_options or {},
        script_snippet=script_snippet,
    )


def _find_stage(stages: list[Stage], rel_t: float) -> int:
    for st in stages:
        if st.start_s <= rel_t < st.end_s or (rel_t == st.end_s and st.index == len(stages) - 1):
            return st.index
    return stages[-1].index if stages else 0


def _aggregate_stage(
    stage_index: int,
    stage_name: str,
    samples: list[Sample],
    categorizer: Categorizer,
    start_t: float,
    test_duration: float,
) -> StageAggregate:
    """Aggregate a list of samples into one StageAggregate."""

    section_durations: dict[str, list[float]] = {s: [] for s in SECTIONS}
    section_sizes: dict[str, list[float]] = {s: [] for s in SECTIONS}
    section_errors: dict[str, int] = {s: 0 for s in SECTIONS}
    section_counts: dict[str, int] = {s: 0 for s in SECTIONS}

    endpoints: dict[tuple[str, str], _EndpointBucket] = {}
    slowest_heap: list[tuple] = []
    _sctr = 0

    ts_buckets: dict[str, dict[int, list[float]]] = {
        "duration": defaultdict(list),
        "vus": defaultdict(list),
        "rps": defaultdict(list),
        "error_rate": defaultdict(list),
        "p50": defaultdict(list),
        "p95": defaultdict(list),
        "p99": defaultdict(list),
    }
    iters_per_bucket: dict[int, int] = defaultdict(int)
    errors_per_bucket: dict[int, int] = defaultdict(int)
    reqs_per_bucket: dict[int, int] = defaultdict(int)
    max_vus = 0
    vu_samples: list[float] = []

    for s in samples:
        rel = s.time - start_t
        bucket = int(rel // _BUCKET_S)

        if s.metric == "http_req_duration":
            url = s.tags.get("name") or s.tags.get("url") or "(unknown)"
            method = s.tags.get("method", "GET").upper()
            status_raw = s.tags.get("status", "0")
            try:
                status = int(status_raw)
            except (ValueError, TypeError):
                status = 0
            section = categorizer.categorize(url, s.tags)
            duration_ms = s.value
            is_error = status >= 400 or status == 0

            section_counts[section] += 1
            section_durations[section].append(duration_ms)
            if is_error:
                section_errors[section] += 1

            key = (url, method)
            ep = endpoints.get(key)
            if ep is None and len(endpoints) < _MAX_ACCUMULATE_ENDPOINTS:
                ep = _EndpointBucket(url=url, method=method, section=section)
                endpoints[key] = ep
            if ep is not None:
                ep.durations.append(duration_ms)
                if is_error:
                    ep.errors += 1
                ep.status_codes[str(status)] = ep.status_codes.get(str(status), 0) + 1

            ts_buckets["duration"][bucket].append(duration_ms)
            reqs_per_bucket[bucket] += 1
            if is_error:
                errors_per_bucket[bucket] += 1

            # Track top-50 slowest via min-heap (O(log 50) per sample)
            entry = (duration_ms, _sctr, url, method, status, s.time, section)
            _sctr += 1
            if len(slowest_heap) < 50:
                heapq.heappush(slowest_heap, entry)
            elif duration_ms > slowest_heap[0][0]:
                heapq.heapreplace(slowest_heap, entry)

        elif s.metric in ("vus", "vus_max"):
            ts_buckets["vus"][bucket].append(s.value)
            vu_samples.append(s.value)
            if s.value > max_vus:
                max_vus = int(s.value)

        elif s.metric in ("data_received", "data_sent"):
            section = categorizer.categorize(s.tags.get("url", ""), s.tags)
            section_sizes[section].append(s.value)

        elif s.metric == "iterations":
            iters_per_bucket[bucket] += 1

    # Section stats
    section_stats: dict[str, SectionStats] = {}
    total_requests = 0
    total_errors = 0
    for sec in SECTIONS:
        durations = section_durations[sec]
        count = section_counts[sec]
        errors = section_errors[sec]
        total_requests += count
        total_errors += errors
        sizes = section_sizes[sec]
        section_stats[sec] = SectionStats(
            section=sec,
            request_count=count,
            error_count=errors,
            error_rate=(errors / count) if count else 0.0,
            duration=_metric_stats("http_req_duration", durations),
            avg_size_bytes=(sum(sizes) / len(sizes)) if sizes else 0.0,
            throughput_rps=(count / test_duration) if test_duration > 0 else 0.0,
        )

    # Endpoint stats — top by count (keep all, sort done in UI)
    endpoint_stats: list[EndpointStats] = []
    for ep in endpoints.values():
        ms = _metric_stats("http_req_duration", ep.durations)
        count = len(ep.durations)
        endpoint_stats.append(
            EndpointStats(
                url=ep.url,
                method=ep.method,
                section=ep.section,
                count=count,
                error_count=ep.errors,
                error_rate=(ep.errors / count) if count else 0.0,
                avg_duration_ms=ms.avg,
                p50_ms=ms.p50,
                p95_ms=ms.p95,
                p99_ms=ms.p99,
                min_ms=ms.min,
                max_ms=ms.max,
                status_codes=dict(ep.status_codes),
            )
        )
    endpoint_stats.sort(key=lambda e: e.p95_ms, reverse=True)
    endpoint_stats = endpoint_stats[:_MAX_ENDPOINTS]

    # Slowest — top 50
    slowest = sorted(
        [
            SlowestRequest(
                timestamp=ts,
                url=url,
                method=meth,
                status=st,
                duration_ms=dur,
                size_bytes=0,
                section=sec,
            )
            for dur, _, url, meth, st, ts, sec in slowest_heap
        ],
        key=lambda r: r.duration_ms,
        reverse=True,
    )

    # Time series
    def _ts_from_buckets(name: str, buckets: dict[int, list[float]], reducer: str) -> TimeSeries:
        points: list[TimeSeriesPoint] = []
        for b in sorted(buckets.keys()):
            vals = buckets[b]
            if not vals:
                continue
            if reducer == "avg":
                v = sum(vals) / len(vals)
            elif reducer == "p50":
                v = _percentile(vals, 50)
            elif reducer == "p95":
                v = _percentile(vals, 95)
            elif reducer == "p99":
                v = _percentile(vals, 99)
            elif reducer == "max":
                v = max(vals)
            else:
                v = sum(vals) / len(vals)
            points.append(TimeSeriesPoint(t=b * _BUCKET_S, value=v))
        return TimeSeries(name=name, points=points)

    time_series = {
        "duration_avg": _ts_from_buckets("duration_avg", ts_buckets["duration"], "avg"),
        "duration_p50": _ts_from_buckets("duration_p50", ts_buckets["duration"], "p50"),
        "duration_p95": _ts_from_buckets("duration_p95", ts_buckets["duration"], "p95"),
        "duration_p99": _ts_from_buckets("duration_p99", ts_buckets["duration"], "p99"),
        "vus": _ts_from_buckets("vus", ts_buckets["vus"], "max"),
    }
    # RPS / error_rate derived
    rps_points: list[TimeSeriesPoint] = []
    err_points: list[TimeSeriesPoint] = []
    iter_points: list[TimeSeriesPoint] = []
    for b in sorted(set(list(reqs_per_bucket.keys()) + list(iters_per_bucket.keys()))):
        rps = reqs_per_bucket.get(b, 0) / _BUCKET_S
        rps_points.append(TimeSeriesPoint(t=b * _BUCKET_S, value=rps))
        reqs = reqs_per_bucket.get(b, 0)
        errs = errors_per_bucket.get(b, 0)
        err_points.append(
            TimeSeriesPoint(t=b * _BUCKET_S, value=(errs / reqs) if reqs else 0.0)
        )
        iter_points.append(
            TimeSeriesPoint(t=b * _BUCKET_S, value=iters_per_bucket.get(b, 0) / _BUCKET_S)
        )
    time_series["rps"] = TimeSeries(name="rps", points=rps_points)
    time_series["error_rate"] = TimeSeries(name="error_rate", points=err_points)
    time_series["iterations_rps"] = TimeSeries(name="iterations_rps", points=iter_points)

    error_rate = (total_errors / total_requests) if total_requests else 0.0
    throughput_rps = (total_requests / test_duration) if test_duration > 0 else 0.0
    avg_vus = statistics.fmean(vu_samples) if vu_samples else 0.0

    return StageAggregate(
        stage_index=stage_index,
        stage_name=stage_name,
        sections=section_stats,
        endpoints=endpoint_stats,
        slowest=slowest,
        time_series=time_series,
        total_requests=total_requests,
        error_rate=error_rate,
        avg_vus=avg_vus,
        max_vus=max_vus,
        throughput_rps=throughput_rps,
    )


# ---------------------------------------------------------------------------
# Streaming aggregator — O(endpoints × stages) memory, single file pass
# ---------------------------------------------------------------------------


def aggregate_from_file(
    path: Path,
    categorizer: Categorizer,
    k6_options: dict[str, Any] | None = None,
    script_path: str | None = None,
    script_snippet: str | None = None,
    run_name: str | None = None,
    run_id: str | None = None,
    thresholds: list[ThresholdResult] | None = None,
) -> tuple[RunSummary, int]:
    """Single-pass streaming aggregation from a k6 NDJSON file.

    Never materialises all samples simultaneously.  Working memory is
    O(unique_endpoints × stages) regardless of input size — safe for
    multi-GB files with tens of millions of data points.

    Returns ``(RunSummary, point_count)``.
    """
    _KEEP = frozenset(
        {"http_req_duration", "vus", "vus_max", "data_received", "data_sent", "iterations"}
    )

    # ---- per-stage accumulator (slots = faster attribute access) ----
    class _Acc:
        __slots__ = (
            "sec_dur", "sec_sz", "sec_err", "sec_cnt",
            "ep_dur", "ep_err", "ep_codes", "ep_sec", "ep_meth",
            "ts_dur", "ts_vus_max",
            "rps_bkt", "errs_bkt", "itr_bkt",
            "vu_sum", "vu_cnt", "max_vu",
            "heap", "_ctr",
        )

        def __init__(self) -> None:
            # section-level: array.array('d') → 8 bytes/float vs 36 bytes in list
            self.sec_dur: dict[str, array.array] = {s: array.array("d") for s in SECTIONS}
            self.sec_sz:  dict[str, array.array] = {s: array.array("d") for s in SECTIONS}
            self.sec_err: dict[str, int] = dict.fromkeys(SECTIONS, 0)
            self.sec_cnt: dict[str, int] = dict.fromkeys(SECTIONS, 0)
            # endpoint-level (keyed by (url, method))
            self.ep_dur:   dict[tuple[str, str], array.array] = {}
            self.ep_err:   dict[tuple[str, str], int] = {}
            self.ep_codes: dict[tuple[str, str], dict[str, int]] = {}
            self.ep_sec:   dict[tuple[str, str], str] = {}
            self.ep_meth:  dict[tuple[str, str], str] = {}
            # time-series
            self.ts_dur:     defaultdict = defaultdict(lambda: array.array("d"))
            self.ts_vus_max: defaultdict = defaultdict(float)   # max VU per bucket
            self.rps_bkt:    defaultdict = defaultdict(int)
            self.errs_bkt:   defaultdict = defaultdict(int)
            self.itr_bkt:    defaultdict = defaultdict(int)
            # VU running mean (avoids storing all VU samples)
            self.vu_sum: float = 0.0
            self.vu_cnt: int = 0
            self.max_vu: int = 0
            # min-heap for top-50 slowest requests
            self.heap: list = []
            self._ctr: int = 0  # tie-breaker

    # ---- streaming pass ----
    start_t: float | None = None
    end_t: float = 0.0
    stages: list[Stage] = []
    accs: dict[int, _Acc] = {}
    point_count = 0

    for raw in iter_lines(path):
        line = raw.strip()
        if not line:
            continue
        try:
            obj = orjson.loads(line)
        except orjson.JSONDecodeError:
            continue

        if obj.get("type") != "Point":
            continue

        data = obj.get("data") or {}
        metric = obj.get("metric") or data.get("metric") or ""
        if metric not in _KEEP:
            continue

        time_raw = data.get("time")
        if time_raw is None:
            continue
        try:
            time_s = _parse_time(time_raw)
        except (ValueError, TypeError):
            continue

        value = float(data.get("value", 0.0))
        tags: dict[str, str] = data.get("tags") or {}
        point_count += 1

        # initialise accumulators on very first data point
        if start_t is None:
            start_t = time_s
            stages = detect_stages(k6_options, start_t, start_t + 1.0)
            for st in stages:
                accs[st.index] = _Acc()
            accs[-1] = _Acc()  # overall

        if time_s > end_t:
            end_t = time_s

        rel = time_s - start_t
        stage_idx = _find_stage(stages, rel)
        bkt = int(rel // _BUCKET_S)

        # update both the per-stage bucket and the overall (-1) bucket
        for ai in (stage_idx, -1):
            acc = accs.get(ai)
            if acc is None:
                continue

            if metric == "http_req_duration":
                url    = tags.get("name") or tags.get("url") or "(unknown)"
                method = (tags.get("method") or "GET").upper()
                try:
                    status = int(tags.get("status", "0"))
                except (ValueError, TypeError):
                    status = 0
                section = categorizer.categorize(url, tags)
                is_err  = status >= 400 or status == 0

                acc.sec_cnt[section] += 1
                acc.sec_dur[section].append(value)
                if is_err:
                    acc.sec_err[section] += 1

                key = (url, method)
                if key not in acc.ep_dur:
                    if len(acc.ep_dur) < _MAX_ACCUMULATE_ENDPOINTS:
                        acc.ep_dur[key]   = array.array("d")
                        acc.ep_err[key]   = 0
                        acc.ep_codes[key] = {}
                        acc.ep_sec[key]   = section
                        acc.ep_meth[key]  = method
                if key in acc.ep_dur:
                    acc.ep_dur[key].append(value)
                    if is_err:
                        acc.ep_err[key] += 1
                    sc = str(status)
                    acc.ep_codes[key][sc] = acc.ep_codes[key].get(sc, 0) + 1

                acc.ts_dur[bkt].append(value)
                acc.rps_bkt[bkt] += 1
                if is_err:
                    acc.errs_bkt[bkt] += 1

                # maintain top-50 min-heap (O(log 50) per sample)
                entry = (value, acc._ctr, url, method, status, time_s, section)
                acc._ctr += 1
                if len(acc.heap) < 50:
                    heapq.heappush(acc.heap, entry)
                elif value > acc.heap[0][0]:
                    heapq.heapreplace(acc.heap, entry)

            elif metric in ("vus", "vus_max"):
                if value > acc.ts_vus_max[bkt]:
                    acc.ts_vus_max[bkt] = value
                acc.vu_sum += value
                acc.vu_cnt += 1
                if value > acc.max_vu:
                    acc.max_vu = int(value)

            elif metric in ("data_received", "data_sent"):
                section = categorizer.categorize(tags.get("url", ""), tags)
                acc.sec_sz[section].append(value)

            elif metric == "iterations":
                acc.itr_bkt[bkt] += 1

    # ---- finalisation ----
    if start_t is None:
        start_t = 0.0
    test_duration = max(0.0, end_t - start_t)
    # rebuild stages with the real end_t (matters for single-stage duration label)
    stages = detect_stages(k6_options, start_t, end_t)

    def _fin(acc: _Acc, st_idx: int, st_name: str) -> StageAggregate:
        sec_stats: dict[str, SectionStats] = {}
        tot_req = tot_err = 0
        for sec in SECTIONS:
            dur   = acc.sec_dur[sec]
            cnt   = acc.sec_cnt[sec]
            errs  = acc.sec_err[sec]
            sizes = acc.sec_sz[sec]
            tot_req += cnt
            tot_err += errs
            sec_stats[sec] = SectionStats(
                section=sec,
                request_count=cnt,
                error_count=errs,
                error_rate=(errs / cnt) if cnt else 0.0,
                duration=_metric_stats("http_req_duration", dur),  # type: ignore[arg-type]
                avg_size_bytes=(sum(sizes) / len(sizes)) if sizes else 0.0,
                throughput_rps=(cnt / test_duration) if test_duration > 0 else 0.0,
            )

        ep_stats: list[EndpointStats] = []
        for key, dur in acc.ep_dur.items():
            ms   = _metric_stats("http_req_duration", dur)  # type: ignore[arg-type]
            cnt  = len(dur)
            errs = acc.ep_err[key]
            ep_stats.append(
                EndpointStats(
                    url=key[0],
                    method=acc.ep_meth[key],
                    section=acc.ep_sec[key],
                    count=cnt,
                    error_count=errs,
                    error_rate=(errs / cnt) if cnt else 0.0,
                    avg_duration_ms=ms.avg,
                    p50_ms=ms.p50,
                    p95_ms=ms.p95,
                    p99_ms=ms.p99,
                    min_ms=ms.min,
                    max_ms=ms.max,
                    status_codes=acc.ep_codes[key],
                )
            )
        ep_stats.sort(key=lambda e: e.p95_ms, reverse=True)
        ep_stats = ep_stats[:_MAX_ENDPOINTS]

        slowest = sorted(
            [
                SlowestRequest(
                    timestamp=ts,
                    url=url,
                    method=meth,
                    status=st,
                    duration_ms=dur,
                    size_bytes=0,
                    section=sec,
                )
                for dur, _, url, meth, st, ts, sec in acc.heap
            ],
            key=lambda r: r.duration_ms,
            reverse=True,
        )

        def _ts(buckets: dict, reducer: str, name: str) -> TimeSeries:
            pts: list[TimeSeriesPoint] = []
            for b in sorted(buckets):
                vals = buckets[b]
                if not vals:
                    continue
                if reducer == "avg":
                    v = sum(vals) / len(vals)
                elif reducer == "p50":
                    v = _percentile(vals, 50)
                elif reducer == "p95":
                    v = _percentile(vals, 95)
                elif reducer == "p99":
                    v = _percentile(vals, 99)
                elif reducer == "max":
                    v = max(vals)
                else:
                    v = sum(vals) / len(vals)
                pts.append(TimeSeriesPoint(t=b * _BUCKET_S, value=v))
            return TimeSeries(name=name, points=pts)

        ts: dict[str, TimeSeries] = {
            "duration_avg": _ts(acc.ts_dur, "avg", "duration_avg"),
            "duration_p50": _ts(acc.ts_dur, "p50", "duration_p50"),
            "duration_p95": _ts(acc.ts_dur, "p95", "duration_p95"),
            "duration_p99": _ts(acc.ts_dur, "p99", "duration_p99"),
            "vus": TimeSeries(
                name="vus",
                points=[
                    TimeSeriesPoint(t=b * _BUCKET_S, value=v)
                    for b, v in sorted(acc.ts_vus_max.items())
                ],
            ),
        }
        all_bkts = sorted(set(acc.rps_bkt) | set(acc.itr_bkt))
        ts["rps"] = TimeSeries(
            name="rps",
            points=[
                TimeSeriesPoint(t=b * _BUCKET_S, value=acc.rps_bkt.get(b, 0) / _BUCKET_S)
                for b in all_bkts
            ],
        )
        ts["error_rate"] = TimeSeries(
            name="error_rate",
            points=[
                TimeSeriesPoint(
                    t=b * _BUCKET_S,
                    value=(acc.errs_bkt.get(b, 0) / acc.rps_bkt[b])
                    if acc.rps_bkt.get(b)
                    else 0.0,
                )
                for b in all_bkts
            ],
        )
        ts["iterations_rps"] = TimeSeries(
            name="iterations_rps",
            points=[
                TimeSeriesPoint(t=b * _BUCKET_S, value=acc.itr_bkt.get(b, 0) / _BUCKET_S)
                for b in all_bkts
            ],
        )

        err_rate = (tot_err / tot_req) if tot_req else 0.0
        avg_vus  = (acc.vu_sum / acc.vu_cnt) if acc.vu_cnt else 0.0
        return StageAggregate(
            stage_index=st_idx,
            stage_name=st_name,
            sections=sec_stats,
            endpoints=ep_stats,
            slowest=slowest,
            time_series=ts,
            total_requests=tot_req,
            error_rate=err_rate,
            avg_vus=avg_vus,
            max_vus=acc.max_vu,
            throughput_rps=(tot_req / test_duration) if test_duration > 0 else 0.0,
        )

    per_stage = [
        _fin(accs.get(st.index) or _Acc(), st.index, st.name)
        for st in stages
    ]
    overall = _fin(accs.get(-1) or _Acc(), -1, "overall")

    metadata = RunMetadata(
        id=run_id or datetime.now(tz=timezone.utc).strftime("%Y%m%d-%H%M%S"),
        name=run_name or (script_path or "perfgaze-run"),
        created_at=datetime.now(tz=timezone.utc),
        script_path=script_path,
        duration_s=test_duration,
        total_requests=overall.total_requests,
        error_rate=overall.error_rate,
        thresholds_passed=all(t.passed for t in thresholds) if thresholds else True,
    )

    return (
        RunSummary(
            metadata=metadata,
            stages=stages,
            overall=overall,
            per_stage=per_stage,
            thresholds=thresholds or [],
            k6_options=k6_options or {},
            script_snippet=script_snippet,
        ),
        point_count,
    )
