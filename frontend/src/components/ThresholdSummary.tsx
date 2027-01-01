import { useStore } from "@/store/useStore";
import { CheckCircle2, XCircle } from "lucide-react";

export function ThresholdSummary() {
    const summary = useStore((s) => s.payload?.summary);
    if (!summary) return null;
    const thresholds = summary.thresholds;
    const passed = thresholds.filter((t) => t.passed);
    const failed = thresholds.filter((t) => !t.passed);

    if (thresholds.length === 0) {
        return (
            <div className="card flex items-center gap-3 text-sm muted">
                <CheckCircle2 className="w-4 h-4" />
                No thresholds defined in this k6 script.
            </div>
        );
    }

    return (
        <div className="card">
            <div className="flex items-center gap-3 mb-2">
                {failed.length === 0 ? (
                    <>
                        <span className="pill pill-ok">
                            <CheckCircle2 className="w-3 h-3" />
                            All thresholds passed
                        </span>
                        <span className="text-xs muted">{passed.length} threshold{passed.length === 1 ? "" : "s"}</span>
                    </>
                ) : (
                    <>
                        <span className="pill pill-err">
                            <XCircle className="w-3 h-3" />
                            {failed.length} failed
                        </span>
                        <span className="text-xs muted">{passed.length} passed</span>
                    </>
                )}
            </div>
            {failed.length > 0 && (
                <ul className="space-y-1 mt-2">
                    {failed.map((t) => (
                        <li key={t.expression} className="font-mono text-xs text-[var(--color-err)]">
                            ✗ {t.expression}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
