import { useState } from "react";
import { useStore } from "@/store/useStore";
import { Download, Copy, Check } from "lucide-react";

export function RawTab() {
    const payload = useStore((s) => s.payload);
    const [copied, setCopied] = useState(false);
    const [query, setQuery] = useState("");
    if (!payload) return null;
    const json = JSON.stringify(payload, null, 2);
    const shown = query ? filterJson(payload, query) : payload;

    const download = (name: string, content: string, type = "application/json") => {
        const blob = new Blob([content], { type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        URL.revokeObjectURL(url);
    };

    const copy = async () => {
        await navigator.clipboard.writeText(json);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    return (
        <div className="space-y-4">
            <div className="card flex flex-wrap items-center gap-2">
                <button className="px-3 py-1.5 text-xs rounded-md border hover:bg-[var(--color-bg-card)] inline-flex items-center gap-1.5"
                    onClick={() => download("perfgaze-summary.json", JSON.stringify(payload.summary, null, 2))}>
                    <Download className="w-3.5 h-3.5" /> summary.json
                </button>
                <button className="px-3 py-1.5 text-xs rounded-md border hover:bg-[var(--color-bg-card)] inline-flex items-center gap-1.5"
                    onClick={() => download("perfgaze-endpoints.csv", endpointsCsv(payload), "text/csv")}>
                    <Download className="w-3.5 h-3.5" /> endpoints.csv
                </button>
                <button className="px-3 py-1.5 text-xs rounded-md border hover:bg-[var(--color-bg-card)] inline-flex items-center gap-1.5"
                    onClick={copy}>
                    {copied ? <Check className="w-3.5 h-3.5 text-[var(--color-ok)]" /> : <Copy className="w-3.5 h-3.5" />}
                    Copy JSON
                </button>
            </div>

            <div className="card">
                <div className="text-sm font-medium mb-2">k6 options</div>
                <pre className="text-xs font-mono p-3 rounded-md bg-[var(--color-bg-card)] overflow-auto max-h-60">
                    {JSON.stringify(payload.summary.k6_options, null, 2)}
                </pre>
            </div>

            {payload.summary.script_snippet && (
                <div className="card">
                    <div className="text-sm font-medium mb-2">Test script</div>
                    <pre className="text-xs font-mono p-3 rounded-md bg-[var(--color-bg-card)] overflow-auto max-h-96">
                        {payload.summary.script_snippet}
                    </pre>
                </div>
            )}

            <div className="card">
                <div className="flex items-center justify-between mb-2">
                    <div className="text-sm font-medium">Raw payload</div>
                    <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="search keys/values…"
                        className="px-2 py-1 text-xs rounded-md border bg-[var(--color-bg)] outline-none focus:border-[var(--color-accent)]"
                    />
                </div>
                <pre className="text-[11px] font-mono p-3 rounded-md bg-[var(--color-bg-card)] overflow-auto max-h-[480px]">
                    {JSON.stringify(shown, null, 2)}
                </pre>
            </div>
        </div>
    );
}

function endpointsCsv(payload: any): string {
    const rows = (payload.summary.overall.endpoints as any[]) || [];
    const head = ["method", "url", "section", "count", "p50_ms", "p95_ms", "p99_ms", "error_rate"];
    const lines = [head.join(",")];
    for (const r of rows) lines.push(head.map((h) => csv(r[h])).join(","));
    return lines.join("\n");
}

function csv(v: any): string {
    if (v == null) return "";
    const s = String(v);
    return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function filterJson(obj: unknown, q: string): unknown {
    const lower = q.toLowerCase();
    const walk = (v: any): any => {
        if (Array.isArray(v)) {
            const out = v.map(walk).filter((x) => x !== undefined);
            return out.length ? out : undefined;
        }
        if (v && typeof v === "object") {
            const out: Record<string, unknown> = {};
            for (const [k, val] of Object.entries(v)) {
                if (k.toLowerCase().includes(lower)) { out[k] = val; continue; }
                const inner = walk(val);
                if (inner !== undefined) out[k] = inner;
            }
            return Object.keys(out).length ? out : undefined;
        }
        return String(v).toLowerCase().includes(lower) ? v : undefined;
    };
    return walk(obj) ?? {};
}
