import { useStore } from "@/store/useStore";
import { MetricTooltip } from "@/components/MetricTooltip";
import { fmtCount, fmtMs, fmtPct } from "@/lib/formatters";
import { selectStageAggregate } from "@/lib/aggregation";
import type { ReactNode } from "react";

export function StatCard({ label, metric, value, sub }: { label: ReactNode; metric?: string; value: ReactNode; sub?: ReactNode }) {
    return (
        <div className="card">
            <div className="text-[11px] uppercase tracking-wider muted">
                {metric ? <MetricTooltip metric={metric} label={typeof label === "string" ? label : undefined} /> : label}
            </div>
            <div className="text-2xl font-semibold mt-1 tabular">{value}</div>
            {sub && <div className="text-xs muted mt-1">{sub}</div>}
        </div>
    );
}

export function StatRow() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const api = agg.sections.api;
    return (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <StatCard label="Requests" value={fmtCount(agg.total_requests)} />
            <StatCard label="Error rate" metric="error_rate" value={fmtPct(agg.error_rate)} />
            <StatCard label="Throughput" metric="rps" value={`${agg.throughput_rps.toFixed(1)} /s`} />
            <StatCard label="Max VUs" metric="vus" value={agg.max_vus.toString()} />
            <StatCard label="p95 (API)" metric="p95" value={fmtMs(api?.duration.p95)} />
            <StatCard label="p99 (API)" metric="p99" value={fmtMs(api?.duration.p99)} />
        </div>
    );
}
