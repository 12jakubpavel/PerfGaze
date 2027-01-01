import { useStore } from "@/store/useStore";
import { fmtDelta, fmtMs, fmtPct } from "@/lib/formatters";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

function StatusPill({ s }: { s: string }) {
    if (s === "improved") return <span className="pill pill-ok"><ArrowDownRight className="w-3 h-3" />improved</span>;
    if (s === "regressed") return <span className="pill pill-err"><ArrowUpRight className="w-3 h-3" />regressed</span>;
    return <span className="pill pill-neutral"><Minus className="w-3 h-3" />stable</span>;
}

export function DiffTab() {
    const diff = useStore((s) => s.payload?.diff);
    if (!diff) {
        return <div className="card muted">No comparison data — run with <code>perfgaze compare a b</code> to populate this tab.</div>;
    }
    return (
        <div className="space-y-4">
            <div className="card flex items-center gap-3">
                <StatusPill s={diff.overall_status} />
                <span className="muted text-sm">Overall comparison status</span>
            </div>

            {diff.stage_warning && (
                <div className="card border-[var(--color-warn)] flex items-start gap-2 text-sm">
                    <AlertTriangle className="w-4 h-4 text-[var(--color-warn)] shrink-0 mt-0.5" />
                    <span>{diff.stage_warning}</span>
                </div>
            )}

            <div className="card overflow-auto">
                <div className="text-sm font-medium mb-2">Metric diff</div>
                <table className="w-full text-sm">
                    <thead className="text-xs uppercase muted text-left">
                        <tr>
                            <th className="py-1.5">Metric</th>
                            <th className="py-1.5 text-right">Baseline</th>
                            <th className="py-1.5 text-right">Current</th>
                            <th className="py-1.5 text-right">Δ</th>
                            <th className="py-1.5 text-center">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {diff.metrics.map((m) => {
                            const baseStr = m.metric.includes("error_rate") ? fmtPct(m.baseline) :
                                m.metric.endsWith("_ms") || m.metric.includes("p95") ? fmtMs(m.baseline) :
                                    m.metric.includes("throughput") ? `${m.baseline.toFixed(1)}/s` :
                                        m.baseline.toLocaleString();
                            const curStr = m.metric.includes("error_rate") ? fmtPct(m.current) :
                                m.metric.endsWith("_ms") || m.metric.includes("p95") ? fmtMs(m.current) :
                                    m.metric.includes("throughput") ? `${m.current.toFixed(1)}/s` :
                                        m.current.toLocaleString();
                            return (
                                <tr key={m.metric} className="border-t">
                                    <td className="py-1.5 font-mono text-xs">{m.metric}</td>
                                    <td className="py-1.5 text-right tabular">{baseStr}</td>
                                    <td className="py-1.5 text-right tabular">{curStr}</td>
                                    <td className={`py-1.5 text-right tabular ${m.status === "regressed" ? "text-[var(--color-err)]" : m.status === "improved" ? "text-[var(--color-ok)]" : ""}`}>{fmtDelta(m.delta_pct)}</td>
                                    <td className="py-1.5 text-center"><StatusPill s={m.status} /></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="card">
                    <div className="text-xs uppercase muted mb-1">Newly broken</div>
                    <ul className="text-sm space-y-1">
                        {diff.thresholds.newly_broken.length === 0 ? <li className="muted">None</li> :
                            diff.thresholds.newly_broken.map((t) => <li key={t} className="font-mono text-xs text-[var(--color-err)]">✗ {t}</li>)}
                    </ul>
                </div>
                <div className="card">
                    <div className="text-xs uppercase muted mb-1">Newly fixed</div>
                    <ul className="text-sm space-y-1">
                        {diff.thresholds.newly_fixed.length === 0 ? <li className="muted">None</li> :
                            diff.thresholds.newly_fixed.map((t) => <li key={t} className="font-mono text-xs text-[var(--color-ok)]">✓ {t}</li>)}
                    </ul>
                </div>
                <div className="card">
                    <div className="text-xs uppercase muted mb-1">Still broken</div>
                    <ul className="text-sm space-y-1">
                        {diff.thresholds.still_broken.length === 0 ? <li className="muted">None</li> :
                            diff.thresholds.still_broken.map((t) => <li key={t} className="font-mono text-xs text-[var(--color-warn)]">⚠ {t}</li>)}
                    </ul>
                </div>
            </div>

            <div className="card overflow-auto">
                <div className="text-sm font-medium mb-2">Endpoint regressions</div>
                <table className="w-full text-sm">
                    <thead className="text-xs uppercase muted text-left">
                        <tr>
                            <th className="py-1.5">Endpoint</th>
                            <th className="py-1.5 text-right">Baseline p95</th>
                            <th className="py-1.5 text-right">Current p95</th>
                            <th className="py-1.5 text-right">Δ</th>
                        </tr>
                    </thead>
                    <tbody>
                        {diff.endpoints.slice(0, 30).map((e) => (
                            <tr key={`${e.method}-${e.url}`} className="border-t">
                                <td className="py-1.5 font-mono text-xs">{e.method} {e.url}</td>
                                <td className="py-1.5 text-right tabular">{fmtMs(e.baseline_p95)}</td>
                                <td className="py-1.5 text-right tabular">{fmtMs(e.current_p95)}</td>
                                <td className={`py-1.5 text-right tabular ${e.status === "regressed" ? "text-[var(--color-err)]" : e.status === "improved" ? "text-[var(--color-ok)]" : ""}`}>
                                    {fmtDelta(e.delta_pct)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
