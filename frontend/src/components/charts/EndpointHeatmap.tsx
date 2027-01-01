import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";
import { fmtMs, fmtPct } from "@/lib/formatters";

/** Endpoint × metric heatmap for the API tab. */
export function EndpointHeatmap({ limit = 12 }: { limit?: number }) {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const rows = [...agg.endpoints].sort((a, b) => b.p95_ms - a.p95_ms).slice(0, limit);
    const maxP95 = rows.reduce((m, e) => Math.max(m, e.p95_ms), 1);
    const maxErr = rows.reduce((m, e) => Math.max(m, e.error_rate), 0.01);

    const heat = (v: number, max: number, color: string) => {
        const x = Math.min(1, v / max);
        return { background: `color-mix(in oklab, ${color} ${Math.round(x * 80)}%, transparent)` };
    };

    return (
        <div className="chart-card">
            <div className="text-sm font-medium mb-3">Endpoint heatmap</div>
            <div className="text-xs">
                <div className="grid grid-cols-[1.5fr_repeat(4,minmax(0,1fr))] gap-1 muted mb-1 px-2">
                    <div>Endpoint</div>
                    <div className="text-right">p50</div>
                    <div className="text-right">p95</div>
                    <div className="text-right">p99</div>
                    <div className="text-right">Errors</div>
                </div>
                <div className="space-y-1">
                    {rows.map((e) => (
                        <div key={`${e.method}-${e.url}`} className="grid grid-cols-[1.5fr_repeat(4,minmax(0,1fr))] gap-1 items-center">
                            <div className="px-2 py-1 truncate font-mono text-[11px]">
                                <span className="text-[var(--color-text-3)]">{e.method}</span> {shorten(e.url)}
                            </div>
                            <div className="px-2 py-1 tabular text-right rounded" style={heat(e.p50_ms, maxP95, "#8b5cf6")}>{fmtMs(e.p50_ms)}</div>
                            <div className="px-2 py-1 tabular text-right rounded" style={heat(e.p95_ms, maxP95, "#8b5cf6")}>{fmtMs(e.p95_ms)}</div>
                            <div className="px-2 py-1 tabular text-right rounded" style={heat(e.p99_ms, maxP95, "#8b5cf6")}>{fmtMs(e.p99_ms)}</div>
                            <div className="px-2 py-1 tabular text-right rounded" style={heat(e.error_rate, maxErr, "#ef4444")}>{fmtPct(e.error_rate)}</div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

function shorten(url: string) {
    const u = url.replace(/^https?:\/\/[^/]+/, "");
    return u.length > 36 ? u.slice(0, 36) + "…" : u;
}
