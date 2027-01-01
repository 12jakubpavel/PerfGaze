import { useStore } from "@/store/useStore";
import { fmtMs, fmtPct, fmtSeconds } from "@/lib/formatters";
import { ChartTitle } from "@/components/MetricTooltip";

export function StageBreakdownTable() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    const setSelected = useStore((s) => s.setSelectedStage);
    if (!summary || summary.stages.length === 0) return null;

    return (
        <div className="card">
            <ChartTitle tip="Metrics per test stage. Click a row to filter all charts and tables to that stage only. Click again to go back to all stages.">
                Stage breakdown
                <span className="ml-2 text-[11px] font-normal text-[var(--color-text-3)]">click to filter</span>
            </ChartTitle>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="text-xs uppercase tracking-wider muted text-left">
                        <tr>
                            <th className="py-2 px-2">Stage</th>
                            <th className="py-2 px-2">Duration</th>
                            <th className="py-2 px-2 text-right">Max VUs</th>
                            <th className="py-2 px-2 text-right">Requests</th>
                            <th className="py-2 px-2 text-right">p95 (API)</th>
                            <th className="py-2 px-2 text-right">Error rate</th>
                            <th className="py-2 px-2 text-right">RPS</th>
                        </tr>
                    </thead>
                    <tbody>
                        {summary.stages.map((stage) => {
                            const agg = summary.per_stage.find((a) => a.stage_index === stage.index);
                            const isSelected = selected === stage.index;
                            return (
                                <tr
                                    key={stage.index}
                                    onClick={() => setSelected(isSelected ? null : stage.index)}
                                    className={`border-t cursor-pointer transition-colors ${isSelected
                                        ? "bg-[color-mix(in_oklab,var(--color-accent)_10%,transparent)]"
                                        : "hover:bg-[var(--color-bg-card)]"}`}
                                >
                                    <td className="py-2 px-2 font-medium flex items-center gap-2">
                                        {stage.name}
                                        {stage.is_baseline && (
                                            <span className="text-[10px] bg-[color-mix(in_oklab,var(--color-accent)_15%,transparent)] text-[var(--color-accent)] px-1.5 py-0.5 rounded">
                                                baseline
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-2 px-2 muted tabular">{fmtSeconds(stage.duration_s)}</td>
                                    <td className="py-2 px-2 tabular text-right">{stage.target_vus}</td>
                                    <td className="py-2 px-2 tabular text-right">{agg ? agg.total_requests.toLocaleString() : "—"}</td>
                                    <td className="py-2 px-2 tabular text-right">{agg ? fmtMs(agg.sections.api?.duration.p95) : "—"}</td>
                                    <td className="py-2 px-2 tabular text-right">
                                        {agg ? (
                                            <span className={agg.error_rate > 0.01 ? "text-[var(--color-err)]" : "text-[var(--color-ok)]"}>
                                                {fmtPct(agg.error_rate)}
                                            </span>
                                        ) : "—"}
                                    </td>
                                    <td className="py-2 px-2 tabular text-right">{agg ? `${agg.throughput_rps.toFixed(1)} /s` : "—"}</td>
                                </tr>
                            );
                        })}
                        <tr
                            onClick={() => setSelected(null)}
                            className={`border-t cursor-pointer font-semibold transition-colors ${selected === null
                                ? "bg-[color-mix(in_oklab,var(--color-accent)_10%,transparent)]"
                                : "hover:bg-[var(--color-bg-card)]"}`}
                        >
                            <td className="py-2 px-2">All stages</td>
                            <td className="py-2 px-2 muted tabular">{fmtSeconds(summary.metadata.duration_s)}</td>
                            <td className="py-2 px-2 tabular text-right">{summary.overall.max_vus}</td>
                            <td className="py-2 px-2 tabular text-right">{summary.overall.total_requests.toLocaleString()}</td>
                            <td className="py-2 px-2 tabular text-right">{fmtMs(summary.overall.sections.api?.duration.p95)}</td>
                            <td className="py-2 px-2 tabular text-right">
                                <span className={summary.overall.error_rate > 0.01 ? "text-[var(--color-err)]" : "text-[var(--color-ok)]"}>
                                    {fmtPct(summary.overall.error_rate)}
                                </span>
                            </td>
                            <td className="py-2 px-2 tabular text-right">{summary.overall.throughput_rps.toFixed(1)} /s</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    );
}
