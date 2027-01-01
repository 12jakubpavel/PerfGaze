import { useStore } from "@/store/useStore";
import { fmtSeconds } from "@/lib/formatters";
import { ChartTitle } from "@/components/MetricTooltip";
import { Clock, Code, Hash, Tag } from "lucide-react";

export function TestConfigCard() {
    const summary = useStore((s) => s.payload?.summary);
    if (!summary) return null;
    const { metadata, stages } = summary;
    const maxVus = Math.max(...stages.map((s) => s.target_vus), 1);

    return (
        <div className="card space-y-4">
            <ChartTitle tip="Test run parameters — script, duration, tags and the k6 load profile that was executed.">
                Test configuration
            </ChartTitle>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                {metadata.script_path && (
                    <div className="flex items-start gap-2">
                        <Code className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-text-3)]" />
                        <div className="min-w-0">
                            <div className="text-[10px] uppercase tracking-wider muted mb-0.5">Script</div>
                            <div className="font-mono text-xs truncate" title={metadata.script_path}>{metadata.script_path}</div>
                        </div>
                    </div>
                )}
                <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-text-3)]" />
                    <div>
                        <div className="text-[10px] uppercase tracking-wider muted mb-0.5">Duration</div>
                        <div className="font-mono text-xs">{fmtSeconds(metadata.duration_s)}</div>
                    </div>
                </div>
                {metadata.script_hash && (
                    <div className="flex items-start gap-2">
                        <Hash className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-text-3)]" />
                        <div>
                            <div className="text-[10px] uppercase tracking-wider muted mb-0.5">Script hash</div>
                            <div className="font-mono text-xs">{metadata.script_hash.slice(0, 14)}…</div>
                        </div>
                    </div>
                )}
                {metadata.tags.length > 0 && (
                    <div className="flex items-start gap-2">
                        <Tag className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-text-3)]" />
                        <div>
                            <div className="text-[10px] uppercase tracking-wider muted mb-0.5">Tags</div>
                            <div className="flex flex-wrap gap-1 mt-0.5">
                                {metadata.tags.map((t) => (
                                    <span key={t} className="px-1.5 py-0.5 rounded text-[10px] bg-[var(--color-bg-card)] border">{t}</span>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {stages.length > 0 && (
                <div>
                    <div className="text-xs muted mb-2">Load profile</div>
                    <div className="flex h-9 rounded-lg overflow-hidden gap-px">
                        {stages.map((s) => {
                            const pct = (s.duration_s / metadata.duration_s) * 100;
                            const intensity = s.target_vus / maxVus;
                            return (
                                <div
                                    key={s.index}
                                    title={`${s.name}: ${fmtSeconds(s.duration_s)}, ${s.target_vus} VUs`}
                                    style={{
                                        width: `${pct}%`,
                                        background: `color-mix(in oklab, var(--color-accent) ${Math.round(intensity * 70 + 10)}%, var(--color-bg-card))`,
                                    }}
                                    className="flex items-center justify-center text-[11px] font-medium overflow-hidden px-1 truncate"
                                >
                                    {pct > 14 ? s.name : ""}
                                </div>
                            );
                        })}
                    </div>
                    <div className="flex items-start justify-between text-[10px] muted mt-1.5">
                        <span>0 s</span>
                        {stages.map((s) => (
                            <span key={s.index} className="truncate text-center" style={{ width: `${(s.duration_s / metadata.duration_s) * 100}%` }}>
                                {s.target_vus} VU{s.target_vus !== 1 ? "s" : ""}
                            </span>
                        ))}
                        <span>{fmtSeconds(metadata.duration_s)}</span>
                    </div>
                </div>
            )}

            {summary.script_snippet && (
                <div>
                    <div className="text-xs muted mb-1.5">Script snippet</div>
                    <pre className="text-[11px] font-mono bg-[var(--color-bg)] rounded-md p-3 overflow-auto max-h-28 text-[var(--color-text-2)] border">
                        {summary.script_snippet}
                    </pre>
                </div>
            )}
        </div>
    );
}
