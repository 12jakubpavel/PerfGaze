import type { PerfgazePayload, EndpointStats } from "@/types/perfgaze";

/**
 * Parse JSON in a dedicated Web Worker so the main thread stays responsive
 * and the browser doesn't freeze/crash on large payloads.
 * Falls back to synchronous JSON.parse when Workers are unavailable.
 */
function parseJsonOffThread(raw: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
        if (typeof Worker === "undefined") {
            // Fallback for environments without Worker support.
            try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
            return;
        }
        const src = `self.onmessage=function(e){try{self.postMessage({ok:true,d:JSON.parse(e.data)});}catch(x){self.postMessage({ok:false,m:String(x)});}}`;
        const url = URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
        const w = new Worker(url);
        w.onmessage = (e) => {
            w.terminate();
            URL.revokeObjectURL(url);
            if (e.data.ok) resolve(e.data.d);
            else reject(new Error(e.data.m));
        };
        w.onerror = (e) => {
            w.terminate();
            URL.revokeObjectURL(url);
            reject(e);
        };
        w.postMessage(raw);
    });
}

/** Read the embedded payload from the <script id="perfgaze-data"> element. */
export async function readEmbeddedPayload(): Promise<PerfgazePayload | null> {
    if (typeof document === "undefined") return null;
    const el = document.getElementById("perfgaze-data");
    if (!el) return null;
    const raw = (el.textContent ?? "").trim();
    if (!raw || raw === "{}") return null;
    try {
        const data = await parseJsonOffThread(raw);
        if (!data || typeof data !== "object" || !(data as Record<string, unknown>).summary) return null;
        return data as PerfgazePayload;
    } catch {
        return null;
    }
}

/** Demo payload used in dev mode when no data has been injected. */
export function demoPayload(): PerfgazePayload {
    // Lightweight synthetic data — enough to render every tab.
    const ts = (n: number, scale = 1) =>
        Array.from({ length: n }, (_, i) => ({
            t: i * 5,
            value: scale * (Math.sin(i / 4) * 0.3 + 0.7 + Math.random() * 0.1),
        }));
    const tsFrom = (start: number, n: number, scale = 1) =>
        Array.from({ length: n }, (_, i) => ({
            t: start + i * 5,
            value: scale * (Math.sin((start / 5 + i) / 4) * 0.3 + 0.7 + Math.random() * 0.1),
        }));
    const section = (count: number, p95: number, errRate = 0.02) => ({
        section: "api" as const,
        request_count: count,
        error_count: Math.round(count * errRate),
        error_rate: errRate,
        duration: { name: "http_req_duration", count, avg: p95 * 0.6, min: 10, max: p95 * 2, p50: p95 * 0.5, p90: p95 * 0.85, p95, p99: p95 * 1.4 },
        avg_size_bytes: 4200,
        throughput_rps: count / 60,
    });

    // ── Stage definitions (k6 ramping-vus — mirrors globalOptions_rampingAPI) ─
    const startVUs = 15;
    const parseDur = (d: string) => {
        const m = d.match(/^(\d+)([smh])$/);
        if (!m) return 0;
        return parseInt(m[1]) * ({ s: 1, m: 60, h: 3600 } as Record<string, number>)[m[2]];
    };
    const k6Stages = [
        { duration: "15m", target: 15 },
        { duration: "0s", target: 45 },
        { duration: "15m", target: 45 },
        { duration: "0s", target: 100 },
        { duration: "15m", target: 100 },
        { duration: "2m", target: 0 },
    ];
    let cursorS = 0;
    let prevT = startVUs;
    const stages = k6Stages.map((s, i) => {
        const dur = parseDur(s.duration);
        const from = prevT;
        const name =
            dur === 0 ? `\u2191 ${s.target} VUs`
                : s.target > from ? `ramp-up \u2192 ${s.target} VUs`
                    : s.target < from ? `ramp-down \u2192 ${s.target} VUs`
                        : `steady @ ${s.target} VUs`;
        const st = {
            name, index: i, duration_s: dur, target_vus: s.target,
            start_s: cursorS, end_s: cursorS + dur,
            exclude_from_aggregates: dur === 0, is_baseline: i === 4,
        };
        cursorS += dur;
        prevT = s.target;
        return st;
    });
    const totalDuration = stages.reduce((sum, s) => sum + s.duration_s, 0) || 60;
    const maxVus = Math.max(...stages.map((s) => s.target_vus), 1);
    // \u2248 0.4 rps/VU across sustaining stages
    const totalRequests = stages
        .filter((s) => s.duration_s > 0)
        .reduce((sum, s) => sum + Math.round(s.duration_s * s.target_vus * 0.4), 0) || 1000;

    // Auto-generate a StageAggregate for every non-instant stage.
    const per_stage = stages
        .filter((s) => s.duration_s > 0)
        .map((stage) => {
            // VU count at start of this stage (accounts for 0s jumps)
            const prevVus = stages.find((s) => s.end_s === stage.start_s)?.target_vus ?? startVUs;
            const vuRatio = stage.target_vus / maxVus;
            const durFrac = stage.duration_s / totalDuration;
            const reqs = Math.max(10, Math.round(totalRequests * durFrac * (0.35 + 0.65 * vuRatio)));
            const p95Api = Math.round(195 + (1 - vuRatio) * 230);
            const errRate = 0.010 + (1 - vuRatio) * 0.030;
            const rps = reqs / stage.duration_s;
            const nPts = Math.max(2, Math.ceil(stage.duration_s / 5));
            const stageEps: EndpointStats[] = [
                { url: "https://x.com/api/users", method: "GET", section: "api" as const, count: Math.round(reqs * 0.33), error_count: Math.round(reqs * 0.33 * errRate * 0.7), error_rate: +(errRate * 0.7).toFixed(4), avg_duration_ms: p95Api * 0.60, p50_ms: p95Api * 0.50, p95_ms: p95Api, p99_ms: p95Api * 1.55, min_ms: 28, max_ms: p95Api * 2.4, avg_size_bytes: 5400, status_codes: { "200": Math.round(reqs * 0.33 * (1 - errRate * 0.7)), "500": Math.round(reqs * 0.33 * errRate * 0.7) } },
                { url: "https://x.com/api/orders", method: "POST", section: "api" as const, count: Math.round(reqs * 0.24), error_count: Math.round(reqs * 0.24 * errRate * 1.6), error_rate: +(errRate * 1.6).toFixed(4), avg_duration_ms: p95Api * 0.85, p50_ms: p95Api * 0.72, p95_ms: p95Api * 1.75, p99_ms: p95Api * 2.80, min_ms: 38, max_ms: p95Api * 4.2, avg_size_bytes: 3200, status_codes: { "201": Math.round(reqs * 0.24 * (1 - errRate * 1.6)), "500": Math.round(reqs * 0.24 * errRate * 1.6) } },
                { url: "https://x.com/", method: "GET", section: "pages" as const, count: Math.round(reqs * 0.19), error_count: Math.round(reqs * 0.19 * errRate * 0.4), error_rate: +(errRate * 0.4).toFixed(4), avg_duration_ms: p95Api * 1.30, p50_ms: p95Api * 1.10, p95_ms: p95Api * 2.10, p99_ms: p95Api * 3.20, min_ms: 75, max_ms: p95Api * 5.0, avg_size_bytes: 42000, status_codes: { "200": Math.round(reqs * 0.19 * (1 - errRate * 0.4)), "404": Math.round(reqs * 0.19 * errRate * 0.4) } },
                { url: "https://x.com/static/app.js", method: "GET", section: "assets" as const, count: Math.round(reqs * 0.21), error_count: 0, error_rate: 0, avg_duration_ms: p95Api * 0.35, p50_ms: p95Api * 0.29, p95_ms: p95Api * 0.58, p99_ms: p95Api * 0.85, min_ms: 9, max_ms: p95Api * 1.2, avg_size_bytes: 80000, status_codes: { "200": Math.round(reqs * 0.21) } },
            ];
            return {
                stage_index: stage.index,
                stage_name: stage.name,
                sections: {
                    pages: { ...section(Math.round(reqs * 0.19), p95Api * 2.10, errRate * 0.4), section: "pages" as const },
                    api: { ...section(Math.round(reqs * 0.57), p95Api, errRate), section: "api" as const },
                    assets: { ...section(Math.round(reqs * 0.21), p95Api * 0.58, 0), section: "assets" as const },
                    other: { ...section(Math.round(reqs * 0.03), p95Api * 0.30, errRate * 0.5), section: "other" as const },
                },
                endpoints: stageEps,
                slowest: Array.from({ length: Math.min(20, Math.max(4, nPts * 2)) }, (_, i) => ({
                    timestamp: Date.now() / 1000 - stage.end_s + i * (stage.duration_s / Math.max(1, nPts * 2 - 1)),
                    url: "https://x.com/api/orders",
                    method: "POST",
                    status: i % Math.max(2, Math.round(1 / errRate / 10)) === 0 ? 500 : 201,
                    duration_ms: p95Api * 1.75 - i * (p95Api * 0.05),
                    size_bytes: 3200,
                    section: "api" as const,
                })),
                time_series: {
                    duration_p50: { name: "duration_p50", points: tsFrom(stage.start_s, nPts, p95Api * 0.50) },
                    duration_p95: { name: "duration_p95", points: tsFrom(stage.start_s, nPts, p95Api) },
                    duration_p99: { name: "duration_p99", points: tsFrom(stage.start_s, nPts, p95Api * 1.60) },
                    rps: { name: "rps", points: tsFrom(stage.start_s, nPts, rps) },
                    vus: {
                        name: "vus", points: Array.from({ length: nPts }, (_, i) => ({
                            t: stage.start_s + i * 5,
                            value: prevVus + (stage.target_vus - prevVus) * (i / Math.max(nPts - 1, 1)),
                        }))
                    },
                    error_rate: { name: "error_rate", points: tsFrom(stage.start_s, nPts, errRate) },
                },
                total_requests: reqs,
                error_rate: errRate,
                avg_vus: (prevVus + stage.target_vus) / 2,
                max_vus: Math.max(prevVus, stage.target_vus),
                throughput_rps: rps,
            };
        });

    return {
        summary: {
            metadata: {
                id: "demo",
                name: "demo run",
                created_at: new Date().toISOString(),
                script_path: "perf-tests/example.js",
                duration_s: totalDuration,
                total_requests: totalRequests,
                error_rate: 0.018,
                thresholds_passed: true,
                tags: ["demo"],
                annotations: [],
            },
            stages,
            overall: {
                stage_index: -1,
                stage_name: "overall",
                sections: {
                    pages: { ...section(800, 320), section: "pages" },
                    api: { ...section(2400, 220), section: "api" },
                    assets: { ...section(900, 85), section: "assets" },
                    other: { ...section(100, 60), section: "other" },
                },
                endpoints: [
                    { url: "https://x.com/api/users", method: "GET", section: "api", count: 1200, error_count: 12, error_rate: 0.01, avg_duration_ms: 180, p50_ms: 160, p95_ms: 320, p99_ms: 510, min_ms: 30, max_ms: 900, avg_size_bytes: 5400, status_codes: { "200": 1188, "500": 12 } },
                    { url: "https://x.com/api/orders", method: "POST", section: "api", count: 600, error_count: 32, error_rate: 0.053, avg_duration_ms: 240, p50_ms: 220, p95_ms: 580, p99_ms: 920, min_ms: 40, max_ms: 1500, avg_size_bytes: 3200, status_codes: { "201": 568, "500": 32 } },
                    { url: "https://x.com/", method: "GET", section: "pages", count: 800, error_count: 4, error_rate: 0.005, avg_duration_ms: 260, p50_ms: 240, p95_ms: 480, p99_ms: 760, min_ms: 80, max_ms: 1200, avg_size_bytes: 42000, status_codes: { "200": 796, "404": 4 } },
                    { url: "https://x.com/static/app.js", method: "GET", section: "assets", count: 600, error_count: 0, error_rate: 0, avg_duration_ms: 70, p50_ms: 60, p95_ms: 120, p99_ms: 180, min_ms: 10, max_ms: 220, avg_size_bytes: 80000, status_codes: { "200": 600 } },
                ],
                slowest: Array.from({ length: 20 }, (_, i) => ({
                    timestamp: Date.now() / 1000 - i,
                    url: "https://x.com/api/orders",
                    method: "POST",
                    status: i % 9 === 0 ? 500 : 200,
                    duration_ms: 1500 - i * 30,
                    size_bytes: 3200,
                    section: "api" as const,
                })),
                time_series: {
                    duration_p50: { name: "duration_p50", points: ts(20, 180) },
                    duration_p95: { name: "duration_p95", points: ts(20, 380) },
                    duration_p99: { name: "duration_p99", points: ts(20, 620) },
                    rps: { name: "rps", points: ts(20, 70) },
                    vus: { name: "vus", points: ts(20, 50) },
                    error_rate: { name: "error_rate", points: ts(20, 0.03) },
                },
                total_requests: totalRequests,
                error_rate: 0.018,
                avg_vus: Math.round(stages.reduce((sum, s) => sum + s.target_vus * s.duration_s, 0) / totalDuration),
                max_vus: maxVus,
                throughput_rps: Math.round(totalRequests / totalDuration * 10) / 10,
            },
            per_stage,
            thresholds: [
                { metric: "http_req_duration{type:api}", expression: "p(95)<500", passed: true, actual_value: 320 },
                { metric: "http_req_failed", expression: "rate<0.01", passed: false, actual_value: 0.018 },
            ],
            k6_options: {
                thresholds: { checks: ["rate==1"], http_req_failed: ["rate==0"] },
                scenarios: {
                    rampingAPI: { executor: "ramping-vus", startVUs, stages: k6Stages, gracefulRampDown: "30s" },
                },
            },
            script_snippet: "export const options = globalOptions_rampingAPI;\n\nexport default function () {\n  // your test logic\n}",
        },
    };
}
