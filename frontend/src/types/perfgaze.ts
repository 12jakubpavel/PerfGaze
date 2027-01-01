// Types mirroring the Python Pydantic models in backend/perfgaze/models/.

export type Section = "pages" | "api" | "assets" | "other";

export interface MetricStats {
    name: string;
    count: number;
    avg: number;
    min: number;
    max: number;
    p50: number;
    p90: number;
    p95: number;
    p99: number;
}

export interface SectionStats {
    section: Section;
    request_count: number;
    error_count: number;
    error_rate: number;
    duration: MetricStats;
    avg_size_bytes: number;
    throughput_rps: number;
}

export interface EndpointStats {
    url: string;
    method: string;
    section: Section;
    count: number;
    error_count: number;
    error_rate: number;
    avg_duration_ms: number;
    p50_ms: number;
    p95_ms: number;
    p99_ms: number;
    min_ms: number;
    max_ms: number;
    avg_size_bytes: number;
    status_codes: Record<string, number>;
}

export interface TimeSeriesPoint { t: number; value: number; }
export interface TimeSeries { name: string; points: TimeSeriesPoint[]; }

export interface SlowestRequest {
    timestamp: number;
    url: string;
    method: string;
    status: number;
    duration_ms: number;
    size_bytes: number;
    section: Section;
}

export interface ThresholdResult {
    metric: string;
    expression: string;
    passed: boolean;
    actual_value?: number | null;
}

export interface CustomMetric {
    name: string;
    value: number | null;
    unit?: string | null;
    description?: string | null;
    tags: Record<string, string>;
    stats?: MetricStats | null;
}

export interface Stage {
    name: string;
    index: number;
    duration_s: number;
    target_vus: number;
    start_s: number;
    end_s: number;
    exclude_from_aggregates: boolean;
    is_baseline: boolean;
}

export interface Annotation {
    timestamp: string;
    author?: string | null;
    body: string;
}

export interface RunMetadata {
    id: string;
    name: string;
    created_at: string;
    script_path?: string | null;
    script_hash?: string | null;
    duration_s: number;
    total_requests: number;
    error_rate: number;
    thresholds_passed: boolean;
    tags: string[];
    annotations: Annotation[];
}

export interface StageAggregate {
    stage_index: number;
    stage_name: string;
    sections: Record<Section, SectionStats>;
    endpoints: EndpointStats[];
    slowest: SlowestRequest[];
    custom_metrics?: CustomMetric[];
    time_series: Record<string, TimeSeries>;
    total_requests: number;
    error_rate: number;
    avg_vus: number;
    max_vus: number;
    throughput_rps: number;
}

export interface RunSummary {
    metadata: RunMetadata;
    stages: Stage[];
    overall: StageAggregate;
    per_stage: StageAggregate[];
    thresholds: ThresholdResult[];
    k6_options: Record<string, unknown>;
    script_snippet?: string | null;
}

export interface MetricDiff {
    metric: string;
    baseline: number;
    current: number;
    delta_abs: number;
    delta_pct: number;
    status: "improved" | "regressed" | "stable" | "neutral";
}

export interface EndpointDiff {
    url: string;
    method: string;
    baseline_p95: number;
    current_p95: number;
    delta_pct: number;
    baseline_err: number;
    current_err: number;
    status: "improved" | "regressed" | "stable" | "neutral";
}

export interface DiffPayload {
    overall_status: "improved" | "regressed" | "stable";
    metrics: MetricDiff[];
    endpoints: EndpointDiff[];
    thresholds: { newly_broken: string[]; newly_fixed: string[]; still_broken: string[] };
    stage_warning?: string | null;
    baseline?: RunSummary;
}

export interface PerfgazePayload {
    summary: RunSummary;
    diff?: DiffPayload;
}
