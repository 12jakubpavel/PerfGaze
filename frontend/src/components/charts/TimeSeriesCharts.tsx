import { useState } from "react";
import {
    Area,
    AreaChart,
    CartesianGrid,
    Legend,
    Line,
    LineChart,
    ReferenceArea,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { useStore } from "@/store/useStore";
import type { Stage, TimeSeries } from "@/types/perfgaze";
import { selectStageAggregate } from "@/lib/aggregation";
import { ChartTitle } from "@/components/MetricTooltip";

const ACCENT = "#8b5cf6";
const COLORS = ["#8b5cf6", "#22c55e", "#f59e0b", "#ef4444", "#3b82f6", "#14b8a6"];

interface MultiLineProps {
    series: { key: string; label: string; color?: string }[];
    height?: number;
    title?: string;
    tip?: string;
    formatY?: (v: number) => string;
}

function tsToRows(seriesMap: Record<string, TimeSeries>, keys: string[]) {
    const rows: Record<string, number | string>[] = [];
    const map: Record<number, Record<string, number>> = {};
    for (const k of keys) {
        const s = seriesMap[k];
        if (!s) continue;
        for (const p of s.points) {
            map[p.t] = map[p.t] || {};
            map[p.t]![k] = p.value;
        }
    }
    for (const t of Object.keys(map).map(Number).sort((a, b) => a - b)) {
        rows.push({ t, ...map[t] });
    }
    return rows;
}

function StageBackdrops({ stages, selected }: { stages: Stage[]; selected: number | null }) {
    return (
        <>
            {stages.map((s, i) => (
                <ReferenceArea
                    key={s.index}
                    x1={s.start_s}
                    x2={s.end_s}
                    fill={i % 2 === 0 ? "currentColor" : "transparent"}
                    fillOpacity={selected == null ? 0.025 : s.index === selected ? 0.06 : 0.01}
                    ifOverflow="extendDomain"
                />
            ))}
        </>
    );
}

export function MultiLineTimeSeries({ series, height = 260, title, tip, formatY }: MultiLineProps) {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    const [hidden, setHidden] = useState<Set<string>>(new Set());
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const data = tsToRows(agg.time_series, series.map((x) => x.key));

    const handleLegendClick = (payload: unknown) => {
        const { dataKey } = payload as { dataKey?: string };
        if (!dataKey) return;
        setHidden((prev) => {
            const next = new Set(prev);
            if (next.has(dataKey)) next.delete(dataKey);
            else next.add(dataKey);
            return next;
        });
    };

    return (
        <div className="chart-card">
            {title && <ChartTitle tip={tip}>{title}</ChartTitle>}
            <ResponsiveContainer width="100%" height={height}>
                <LineChart data={data} margin={{ left: 4, right: 8, top: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="t" tickFormatter={(v) => `${v}s`} stroke="var(--color-text-3)" fontSize={11} />
                    <YAxis stroke="var(--color-text-3)" fontSize={11} tickFormatter={formatY} />
                    <Tooltip
                        contentStyle={{ background: "var(--color-bg-elevated)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                        formatter={(v: number) => formatY ? formatY(v) : v.toFixed(1)}
                        labelFormatter={(v) => `t = ${v}s`}
                    />
                    <Legend
                        iconType="line"
                        wrapperStyle={{ fontSize: 11, cursor: "pointer" }}
                        onClick={handleLegendClick}
                        formatter={(value: string, entry: unknown) => {
                            const { dataKey } = entry as { dataKey?: string };
                            const isHidden = hidden.has(dataKey ?? "");
                            return (
                                <span style={{ opacity: isHidden ? 0.4 : 1, textDecoration: isHidden ? "line-through" : "none" }}>
                                    {value}
                                </span>
                            );
                        }}
                    />
                    <StageBackdrops stages={summary.stages} selected={selected} />
                    {series.map((s, i) => (
                        <Line
                            key={s.key}
                            type="monotone"
                            dataKey={s.key}
                            name={s.label}
                            stroke={s.color ?? COLORS[i % COLORS.length]}
                            strokeWidth={1.75}
                            dot={false}
                            activeDot={{ r: 3 }}
                            isAnimationActive={false}
                            hide={hidden.has(s.key)}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}

export function ResponseTimeChart() {
    return (
        <MultiLineTimeSeries
            title="Response time over time"
            tip="Latency percentiles sampled throughout the test. Click a legend item to show/hide that series."
            series={[
                { key: "duration_p50", label: "p50" },
                { key: "duration_p95", label: "p95" },
                { key: "duration_p99", label: "p99" },
            ]}
            formatY={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`)}
        />
    );
}

export function ThroughputChart() {
    return (
        <MultiLineTimeSeries
            title="Throughput + VUs"
            tip="Requests per second (RPS) and concurrent virtual users over time. Click legend items to isolate a series."
            series={[
                { key: "rps", label: "Requests / s", color: "#8b5cf6" },
                { key: "vus", label: "VUs", color: "#22c55e" },
            ]}
            formatY={(v) => v.toFixed(0)}
        />
    );
}

export function ErrorRateChart() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const data = (agg.time_series.error_rate?.points ?? []).map((p) => ({ t: p.t, value: p.value * 100 }));
    return (
        <div className="chart-card">
            <ChartTitle tip="Percentage of requests that returned an error (4xx/5xx or network failure). Healthy services stay below 1%.">Error rate over time</ChartTitle>
            <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={data} margin={{ left: 4, right: 8, top: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="t" tickFormatter={(v) => `${v}s`} stroke="var(--color-text-3)" fontSize={11} />
                    <YAxis stroke="var(--color-text-3)" fontSize={11} tickFormatter={(v) => `${v.toFixed(1)}%`} />
                    <Tooltip
                        contentStyle={{ background: "var(--color-bg-elevated)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                        formatter={(v: number) => `${v.toFixed(2)}%`}
                    />
                    <StageBackdrops stages={summary.stages} selected={selected} />
                    <Area type="monotone" dataKey="value" name="Error rate" stroke="#ef4444" fill="rgba(239,68,68,0.18)" isAnimationActive={false} />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

export { ACCENT, COLORS };
