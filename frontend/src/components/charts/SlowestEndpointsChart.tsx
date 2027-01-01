import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";
import { fmtMs } from "@/lib/formatters";
import { ChartTitle } from "@/components/MetricTooltip";

export function SlowestEndpointsChart({ limit = 10 }: { limit?: number }) {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const data = [...agg.endpoints]
        .sort((a, b) => b.p95_ms - a.p95_ms)
        .slice(0, limit)
        .map((e) => ({
            name: `${e.method} ${shorten(e.url)}`,
            p95: e.p95_ms,
            err: e.error_rate,
        }));

    return (
        <div className="chart-card">
            <ChartTitle tip="Endpoints ranked by p95 response time. The horizontal bar shows how far each endpoint is from your latency budget.">Top {limit} slowest endpoints (p95)</ChartTitle>
            <ResponsiveContainer width="100%" height={Math.max(40 * limit, 240)}>
                <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                    <XAxis type="number" tickFormatter={(v) => fmtMs(v)} stroke="var(--color-text-3)" fontSize={11} />
                    <YAxis type="category" dataKey="name" stroke="var(--color-text-3)" fontSize={11} width={220} />
                    <Tooltip
                        contentStyle={{ background: "var(--color-bg-elevated)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                        formatter={(v: number) => fmtMs(v)}
                    />
                    <Bar dataKey="p95" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
}

function shorten(url: string) {
    return url.replace(/^https?:\/\/[^/]+/, "").slice(0, 40);
}
