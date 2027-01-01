import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";
import { ChartTitle } from "@/components/MetricTooltip";

const BUCKETS = [
    { name: "Fast (<300ms)", color: "#22c55e", max: 300 },
    { name: "Acceptable (<1s)", color: "#84cc16", max: 1000 },
    { name: "Slow (<3s)", color: "#f59e0b", max: 3000 },
    { name: "Very slow (≥3s)", color: "#ef4444", max: Infinity },
];

export function DistributionDonut() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    if (!summary) return null;
    const agg = selectStageAggregate(summary, selected);

    // Approximate distribution from per-endpoint percentiles. For a real impl we'd
    // need raw samples but this gives a directionally correct picture.
    const counts = BUCKETS.map(() => 0);
    let failed = 0;
    for (const ep of agg.endpoints) {
        // Estimate by p50 — generous approximation.
        const score = ep.p50_ms;
        for (let i = 0; i < BUCKETS.length; i++) {
            if (score < BUCKETS[i]!.max) {
                counts[i]! += ep.count - ep.error_count;
                break;
            }
        }
        failed += ep.error_count;
    }
    const data = BUCKETS.map((b, i) => ({ name: b.name, value: counts[i] ?? 0, color: b.color }));
    data.push({ name: "Failed", value: failed, color: "#71717a" });

    return (
        <div className="chart-card">
            <ChartTitle tip="Approximate distribution of successful requests by response speed. Based on p50 per endpoint — useful for estimating what fraction of users had a good experience.">User experience distribution</ChartTitle>
            <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                    <Pie data={data} dataKey="value" innerRadius={55} outerRadius={90} strokeWidth={1}>
                        {data.map((d, i) => (
                            <Cell key={i} fill={d.color} stroke="var(--color-bg-elevated)" />
                        ))}
                    </Pie>
                    <Tooltip
                        contentStyle={{ background: "var(--color-bg-elevated)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                        formatter={(v: number) => v.toLocaleString()}
                    />
                </PieChart>
            </ResponsiveContainer>
            <div className="grid grid-cols-2 gap-y-1 text-xs mt-2">
                {data.map((d) => (
                    <div key={d.name} className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-sm" style={{ background: d.color }} />
                        <span className="muted">{d.name}</span>
                        <span className="ml-auto tabular">{d.value.toLocaleString()}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
