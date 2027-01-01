import { useStore } from "@/store/useStore";
import { fmtRelativeTime } from "@/lib/formatters";
import { Activity } from "lucide-react";

export function RunHeader() {
    const summary = useStore((s) => s.payload?.summary);
    if (!summary) return null;
    const m = summary.metadata;
    return (
        <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-accent-soft)] flex items-center justify-center">
                <Activity className="w-4 h-4 text-[var(--color-accent)]" />
            </div>
            <div className="leading-tight">
                <div className="text-sm font-medium">{m.name}</div>
                <div className="text-xs muted">
                    {new Date(m.created_at).toLocaleString()} · {fmtRelativeTime(m.created_at)}
                </div>
            </div>
        </div>
    );
}
