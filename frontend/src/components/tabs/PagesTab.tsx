import { EndpointTable } from "@/components/EndpointTable";
import { PayloadScatter } from "@/components/charts/PayloadScatter";
import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";
import { fmtMs, fmtBytes } from "@/lib/formatters";

export function PagesTab() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const pages = agg.endpoints.filter((e) => e.section === "pages").sort((a, b) => b.p95_ms - a.p95_ms);

    return (
        <div className="space-y-4">
            <div className="card">
                <div className="text-sm font-medium mb-3">Page load time breakdown (top 10)</div>
                <div className="space-y-1.5">
                    {pages.slice(0, 10).map((p) => {
                        const max = pages[0]?.p95_ms || 1;
                        return (
                            <div key={p.url} className="grid grid-cols-[1fr_auto] gap-3 items-center text-xs">
                                <div className="font-mono truncate" title={p.url}>{p.url}</div>
                                <div className="flex items-center gap-2 w-[260px]">
                                    <div className="flex-1 h-2 rounded-full bg-[var(--color-bg-card)] overflow-hidden">
                                        <div
                                            className="h-full bg-[var(--color-accent)]"
                                            style={{ width: `${(p.p95_ms / max) * 100}%` }}
                                        />
                                    </div>
                                    <span className="tabular w-14 text-right">{fmtMs(p.p95_ms)}</span>
                                    <span className="muted tabular w-14 text-right">{fmtBytes(p.avg_size_bytes)}</span>
                                </div>
                            </div>
                        );
                    })}
                    {pages.length === 0 && <div className="muted text-sm">No page requests detected in this stage.</div>}
                </div>
            </div>

            <PayloadScatter />
            <EndpointTable section="pages" />
        </div>
    );
}
