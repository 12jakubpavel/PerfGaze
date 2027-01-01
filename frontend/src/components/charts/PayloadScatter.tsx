import { Scatter, ScatterChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid, ZAxis } from "recharts";
import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";
import { fmtMs, fmtBytes } from "@/lib/formatters";

export function PayloadScatter() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);
    const data = agg.endpoints.map((e) => ({
        x: e.avg_size_bytes || 1000,
        y: e.p95_ms,
        z: e.count,
        name: e.url,
    }));

    return (
        <div className="chart-card">
            <div className="text-sm font-medium mb-2">Payload size vs response time</div>
            <ResponsiveContainer width="100%" height={260}>
                <ScatterChart margin={{ left: 4, right: 8, top: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis type="number" dataKey="x" name="size" tickFormatter={(v) => fmtBytes(v)} stroke="var(--color-text-3)" fontSize={11} />
                    <YAxis type="number" dataKey="y" name="p95" tickFormatter={(v) => fmtMs(v)} stroke="var(--color-text-3)" fontSize={11} />
                    <ZAxis type="number" dataKey="z" range={[20, 280]} />
                    <Tooltip
                        cursor={{ strokeDasharray: "3 3" }}
                        contentStyle={{ background: "var(--color-bg-elevated)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                        formatter={(v: number, n: string) => (n === "p95" ? fmtMs(v) : n === "size" ? fmtBytes(v) : v)}
                    />
                    <Scatter data={data} fill="#8b5cf6" fillOpacity={0.7} />
                </ScatterChart>
            </ResponsiveContainer>
        </div>
    );
}
