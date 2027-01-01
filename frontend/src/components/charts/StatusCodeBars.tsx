import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";

const COLORS: Record<string, string> = {
    "2xx": "#22c55e",
    "3xx": "#3b82f6",
    "4xx": "#f59e0b",
    "5xx": "#ef4444",
    other: "#71717a",
};

function bucket(code: string): string {
    const n = parseInt(code, 10);
    if (!Number.isFinite(n) || n === 0) return "other";
    if (n < 300) return "2xx";
    if (n < 400) return "3xx";
    if (n < 500) return "4xx";
    return "5xx";
}

export function StatusCodeBars({ limit = 8 }: { limit?: number }) {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const rows = [...agg.endpoints]
        .sort((a, b) => b.count - a.count)
        .slice(0, limit)
        .map((e) => {
            const out: Record<string, number | string> = { name: shorten(e.url), "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, other: 0 };
            for (const [code, count] of Object.entries(e.status_codes)) {
                const b = bucket(code);
                out[b] = (out[b] as number) + count;
            }
            return out;
        });

    return (
        <div className="chart-card">
            <div className="text-sm font-medium mb-2">Status codes by endpoint</div>
            <ResponsiveContainer width="100%" height={Math.max(40 * limit, 240)}>
                <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 8, top: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                    <XAxis type="number" stroke="var(--color-text-3)" fontSize={11} />
                    <YAxis type="category" dataKey="name" stroke="var(--color-text-3)" fontSize={11} width={180} />
                    <Tooltip contentStyle={{ background: "var(--color-bg-elevated)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {(["2xx", "3xx", "4xx", "5xx", "other"] as const).map((k) => (
                        <Bar key={k} dataKey={k} stackId="s" fill={COLORS[k]} />
                    ))}
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function shorten(url: string) {
    const u = url.replace(/^https?:\/\/[^/]+/, "");
    return u.length > 30 ? u.slice(0, 30) + "…" : u;
}
