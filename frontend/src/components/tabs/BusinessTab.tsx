import { StatRow } from "@/components/StatRow";
import { ResponseTimeChart, ErrorRateChart, ThroughputChart } from "@/components/charts/TimeSeriesCharts";
import { DistributionDonut } from "@/components/charts/DistributionDonut";
import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";
import { fmtMs, fmtPct, fmtSeconds } from "@/lib/formatters";
import { CheckCircle2, XCircle } from "lucide-react";
import { ChartTitle, MetricTooltip } from "@/components/MetricTooltip";
import type { EndpointStats } from "@/types/perfgaze";
import {
    Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer,
    Tooltip, XAxis, YAxis,
} from "recharts";

/** Approximate Apdex score (T=500 ms) from endpoint stats. */
function computeApdex(endpoints: EndpointStats[], T = 500): number {
    let total = 0, sat = 0, tol = 0;
    for (const ep of endpoints) {
        const ok = ep.count - ep.error_count;
        total += ep.count;
        if (ep.p95_ms <= T) {
            sat += ok * 0.96; tol += ok * 0.04;
        } else if (ep.p95_ms <= 4 * T) {
            if (ep.p50_ms <= T) { sat += ok * 0.55; tol += ok * 0.38; }
            else { sat += ok * 0.12; tol += ok * 0.50; }
        } else {
            sat += ok * 0.03; tol += ok * 0.12;
        }
    }
    if (total === 0) return 1;
    return Math.min(1, (sat + tol / 2) / total);
}

function apdexLabel(score: number) {
    if (score >= 0.94) return { text: "Excellent", color: "var(--color-ok)" };
    if (score >= 0.85) return { text: "Good", color: "#84cc16" };
    if (score >= 0.70) return { text: "Fair", color: "var(--color-warn)" };
    if (score >= 0.50) return { text: "Poor", color: "#f97316" };
    return { text: "Unacceptable", color: "var(--color-err)" };
}

const SECTION_COLORS: Record<string, string> = {
    api: "#8b5cf6", pages: "#3b82f6", assets: "#22c55e", other: "#71717a",
};

export function BusinessTab() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const passed = summary.metadata.thresholds_passed;

    const apdexScore = computeApdex(agg.endpoints);
    const apdexInfo = apdexLabel(apdexScore);

    // Per-section stats
    const sectionOrder = ["api", "pages", "assets", "other"] as const;
    const sectionRows = sectionOrder.map((sec) => {
        const s = agg.sections[sec];
        return s ? { sec, s } : null;
    }).filter(Boolean) as { sec: string; s: (typeof agg.sections)[typeof sectionOrder[number]] }[];

    // Stage comparison data (only if per_stage has data)
    const stageCompData = summary.per_stage.length > 0
        ? summary.per_stage.map((sa) => {
            const stDef = summary.stages.find((st) => st.index === sa.stage_index);
            return {
                name: stDef?.name ?? `Stage ${sa.stage_index}`,
                p95: sa.sections.api?.duration.p95 ?? 0,
                error: +(sa.error_rate * 100).toFixed(2),
                rps: +sa.throughput_rps.toFixed(1),
            };
        })
        : [];

    return (
        <div className="space-y-4">
            {/* Threshold status */}
            <div className={`card flex items-center gap-4 ${passed ? "" : "border-[var(--color-err)]"}`}>
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${passed ? "bg-[color-mix(in_oklab,var(--color-ok)_15%,transparent)] text-[var(--color-ok)]" : "bg-[color-mix(in_oklab,var(--color-err)_15%,transparent)] text-[var(--color-err)]"}`}>
                    {passed ? <CheckCircle2 className="w-6 h-6" /> : <XCircle className="w-6 h-6" />}
                </div>
                <div>
                    <div className="text-lg font-semibold">
                        {passed ? "All performance goals met" : "Performance goals not met"}
                    </div>
                    <div className="muted text-sm">
                        {summary.metadata.total_requests.toLocaleString()} requests · error rate {fmtPct(agg.error_rate)} ·
                        throughput {agg.throughput_rps.toFixed(1)} req/s
                    </div>
                </div>
            </div>

            {/* Apdex + quick KPIs row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* Apdex card */}
                <div className="card col-span-2 md:col-span-1">
                    <div className="text-[11px] uppercase tracking-wider muted">
                        <MetricTooltip metric="apdex" label="Apdex (T=500 ms)" />
                    </div>
                    <div className="text-2xl font-semibold tabular mt-1" style={{ color: apdexInfo.color }}>
                        {apdexScore.toFixed(2)}
                    </div>
                    <div className="text-xs mt-1 font-medium" style={{ color: apdexInfo.color }}>{apdexInfo.text}</div>
                </div>
                <div className="card">
                    <div className="text-[11px] uppercase tracking-wider muted">
                        <MetricTooltip metric="total_requests" label="Total requests" />
                    </div>
                    <div className="text-2xl font-semibold tabular mt-1">{agg.total_requests.toLocaleString()}</div>
                </div>
                <div className="card">
                    <div className="text-[11px] uppercase tracking-wider muted">
                        <MetricTooltip metric="p95_api" label="p95 (API)" />
                    </div>
                    <div className="text-2xl font-semibold tabular mt-1">{fmtMs(agg.sections.api?.duration.p95)}</div>
                </div>
                <div className="card">
                    <div className="text-[11px] uppercase tracking-wider muted">
                        <MetricTooltip metric="error_rate" label="Error rate" />
                    </div>
                    <div className={`text-2xl font-semibold tabular mt-1 ${agg.error_rate > 0.01 ? "text-[var(--color-err)]" : ""}`}>
                        {fmtPct(agg.error_rate)}
                    </div>
                </div>
            </div>

            <StatRow />

            {/* Section performance overview */}
            <div className="card">
                <ChartTitle tip="Key metrics per request category. API = backend calls, Pages = HTML documents, Assets = JS/CSS/images, Other = uncategorised.">
                    Traffic by section
                </ChartTitle>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="text-xs uppercase tracking-wider muted text-left">
                            <tr>
                                <th className="py-2 px-2">Section</th>
                                <th className="py-2 px-2 text-right">Requests</th>
                                <th className="py-2 px-2 text-right">% of total</th>
                                <th className="py-2 px-2 text-right">p50</th>
                                <th className="py-2 px-2 text-right">p95</th>
                                <th className="py-2 px-2 text-right">Error rate</th>
                                <th className="py-2 px-2 text-right">RPS</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sectionRows.map(({ sec, s }) => {
                                const pct = agg.total_requests > 0 ? s.request_count / agg.total_requests : 0;
                                return (
                                    <tr key={sec} className="border-t hover:bg-[var(--color-bg-card)] transition-colors">
                                        <td className="py-2 px-2">
                                            <span className="inline-flex items-center gap-2">
                                                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: SECTION_COLORS[sec] ?? "#71717a" }} />
                                                <span className="capitalize font-medium">{sec}</span>
                                            </span>
                                        </td>
                                        <td className="py-2 px-2 tabular text-right">{s.request_count.toLocaleString()}</td>
                                        <td className="py-2 px-2 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <div className="w-16 h-1.5 rounded-full bg-[var(--color-bg-card)] overflow-hidden">
                                                    <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: SECTION_COLORS[sec] ?? "#71717a" }} />
                                                </div>
                                                <span className="tabular text-xs">{fmtPct(pct, 1)}</span>
                                            </div>
                                        </td>
                                        <td className="py-2 px-2 tabular text-right">{fmtMs(s.duration.p50)}</td>
                                        <td className="py-2 px-2 tabular text-right">{fmtMs(s.duration.p95)}</td>
                                        <td className="py-2 px-2 tabular text-right">
                                            <span className={s.error_rate > 0.01 ? "text-[var(--color-err)]" : ""}>
                                                {fmtPct(s.error_rate)}
                                            </span>
                                        </td>
                                        <td className="py-2 px-2 tabular text-right">{s.throughput_rps.toFixed(1)} /s</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <DistributionDonut />
                <ErrorRateChart />
            </div>

            <ResponseTimeChart />
            <ThroughputChart />

            {/* Stage comparison chart */}
            {stageCompData.length > 0 && (
                <div className="chart-card">
                    <ChartTitle tip="p95 API latency and error rate per test stage. Compare how performance evolves across ramp-up, steady-state, and ramp-down.">
                        Stage performance comparison
                    </ChartTitle>
                    <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={stageCompData} margin={{ left: 4, right: 8, top: 6, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                            <XAxis dataKey="name" stroke="var(--color-text-3)" fontSize={11} />
                            <YAxis yAxisId="left" stroke="var(--color-text-3)" fontSize={11} tickFormatter={(v) => `${v}ms`} />
                            <YAxis yAxisId="right" orientation="right" stroke="var(--color-text-3)" fontSize={11} tickFormatter={(v) => `${v}%`} />
                            <Tooltip
                                contentStyle={{ background: "var(--color-bg-elevated)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                                formatter={(v: number, name: string) => name === "p95 (ms)" ? `${v} ms` : `${v}%`}
                            />
                            <Bar yAxisId="left" dataKey="p95" name="p95 (ms)" radius={[4, 4, 0, 0]}>
                                {stageCompData.map((entry, i) => (
                                    <Cell key={i} fill={`color-mix(in oklab, var(--color-accent) ${60 + i * 15}%, #3b82f6)`} />
                                ))}
                            </Bar>
                            <Bar yAxisId="right" dataKey="error" name="Error %" fill="rgba(239,68,68,0.55)" radius={[4, 4, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                    <div className="flex items-center gap-4 mt-2 text-xs muted">
                        <span className="flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-sm bg-[var(--color-accent)]" /> p95 API latency (left axis)
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span className="w-3 h-3 rounded-sm bg-[rgba(239,68,68,0.55)]" /> Error rate % (right axis)
                        </span>
                    </div>
                </div>
            )}

            {/* Threshold details */}
            {summary.thresholds.length > 0 && (
                <div className="card">
                    <ChartTitle tip="k6 threshold checks defined in your test script. A failed threshold means the SLO was breached.">
                        Threshold results
                    </ChartTitle>
                    <div className="space-y-1">
                        {summary.thresholds.map((t, i) => (
                            <div key={i} className="flex items-center gap-3 py-1.5 border-b last:border-0 text-sm">
                                <span className={`shrink-0 text-xs font-semibold ${t.passed ? "text-[var(--color-ok)]" : "text-[var(--color-err)]"}`}>
                                    {t.passed ? "PASS" : "FAIL"}
                                </span>
                                <span className="font-mono text-xs truncate flex-1" title={t.metric}>{t.metric}</span>
                                <span className="font-mono text-xs muted shrink-0">{t.expression}</span>
                                {t.actual_value != null && (
                                    <span className={`font-mono text-xs shrink-0 tabular ${!t.passed ? "text-[var(--color-err)]" : ""}`}>
                                        actual: {typeof t.actual_value === "number" && t.actual_value < 10
                                            ? fmtPct(t.actual_value)
                                            : `${(t.actual_value as number).toFixed(0)} ms`}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

