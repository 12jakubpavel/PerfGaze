import { cn } from "@/lib/cn";
import { Info } from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";

interface Props {
    metric: string;
    label?: string;
    className?: string;
}

/** Plain-English explanations for every metric the dashboard surfaces. */
const EXPLANATIONS: Record<string, { title: string; body: string; good: string }> = {
    p50: {
        title: "p50 (median)",
        body: "50% of requests were faster than this value. Half were slower. It represents the typical user experience.",
        good: "Should be well below your performance SLO.",
    },
    p90: {
        title: "p90 (90th percentile)",
        body: "90% of requests were faster than this value, 10% were slower.",
        good: "A useful midpoint — captures slow-but-not-tail-end behavior.",
    },
    p95: {
        title: "p95 (95th percentile)",
        body: "95% of requests were faster than this. 5% were slower. Out of 100 users, 5 will experience this latency or worse.",
        good: "Common SLO target. Lower is better.",
    },
    p99: {
        title: "p99 (99th percentile)",
        body: "99% of requests were faster than this. The slowest 1% of users.",
        good: "Reveals tail latency caused by GC pauses, cold caches, locks.",
    },
    avg: {
        title: "Average (mean)",
        body: "Arithmetic mean of all response times. Sensitive to outliers — prefer percentiles for SLOs.",
        good: "Useful as a sanity check, not as an SLO target.",
    },
    error_rate: {
        title: "Error rate",
        body: "Percentage of requests that returned an HTTP error (4xx/5xx) or failed at the network layer.",
        good: "Typically <1% under healthy load.",
    },
    rps: {
        title: "Throughput (rps)",
        body: "Requests per second handled by the system. Higher means more capacity, but not necessarily better — compare against latency.",
        good: "Should rise smoothly under increasing VUs until you hit a knee.",
    },
    vus: {
        title: "Virtual users (VUs)",
        body: "Concurrent simulated users at this moment in time. Driven by your k6 stages config.",
        good: "Used to interpret why latency or error rate changes.",
    },
    iterations: {
        title: "Iterations",
        body: "How many times your default function ran. Each iteration may issue many HTTP requests.",
        good: "Compare to target iterations to detect dropped runs.",
    },
    apdex: {
        title: "Apdex score",
        body: "Application Performance Index: a 0–1 score estimating user satisfaction. Satisfied = response ≤ T (500 ms), Tolerated = T–4T, Frustrated = >4T or error.",
        good: "≥0.94 Excellent · 0.85–0.94 Good · 0.70–0.85 Fair · <0.70 Poor",
    },
    response_size: {
        title: "Avg response size",
        body: "Average byte size of HTTP responses. Large payloads slow down perceived performance even when server latency is low.",
        good: "API responses ideally under 50 kB; pages may be larger.",
    },
    total_requests: {
        title: "Total requests",
        body: "Total HTTP requests issued during the test window (or selected stage). Includes all sections (API, pages, assets, other).",
        good: "Higher is better when latency stays within SLO.",
    },
    max_vus: {
        title: "Max VUs",
        body: "Peak number of concurrent virtual users observed during the test (or selected stage).",
        good: "Should match your intended load profile target.",
    },
    p95_api: {
        title: "p95 – API endpoints",
        body: "95th-percentile response time across all API section requests. 5% of API calls were slower than this.",
        good: "Common SLO target for REST APIs is p95 < 500 ms.",
    },
};

export function MetricTooltip({ metric, label, className }: Props) {
    const info = EXPLANATIONS[metric] ?? {
        title: metric,
        body: `No description available for ${metric}.`,
        good: "",
    };
    return (
        <Tooltip.Provider delayDuration={120}>
            <Tooltip.Root>
                <Tooltip.Trigger asChild>
                    <span className={cn("inline-flex items-center gap-1 cursor-help", className)}>
                        {label ?? metric}
                        <Info className="w-3 h-3 opacity-60" />
                    </span>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                    <Tooltip.Content
                        side="top"
                        sideOffset={6}
                        className="max-w-xs rounded-lg border bg-[var(--color-bg-elevated)] p-3 shadow-lg text-xs leading-relaxed z-50"
                    >
                        <div className="font-medium text-[var(--color-text)] mb-1">{info.title}</div>
                        <div className="text-[var(--color-text-2)] mb-1">{info.body}</div>
                        {info.good && (
                            <div className="text-[var(--color-text-3)] italic">{info.good}</div>
                        )}
                        <Tooltip.Arrow className="fill-[var(--color-border)]" />
                    </Tooltip.Content>
                </Tooltip.Portal>
            </Tooltip.Root>
        </Tooltip.Provider>
    );
}

/** Tooltip-enhanced chart card title. Pass `tip` to show an info icon. */
export function ChartTitle({ children, tip }: { children: ReactNode; tip?: string }) {
    if (!tip) return <div className="text-sm font-medium mb-2">{children}</div>;
    return (
        <Tooltip.Provider delayDuration={120}>
            <Tooltip.Root>
                <Tooltip.Trigger asChild>
                    <div className="text-sm font-medium mb-2 inline-flex items-center gap-1.5 cursor-help select-none">
                        {children}
                        <Info className="w-3.5 h-3.5 opacity-40" />
                    </div>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                    <Tooltip.Content
                        side="top"
                        sideOffset={6}
                        className="max-w-xs rounded-lg border bg-[var(--color-bg-elevated)] p-3 shadow-lg text-xs leading-relaxed z-50"
                    >
                        {tip}
                        <Tooltip.Arrow className="fill-[var(--color-border)]" />
                    </Tooltip.Content>
                </Tooltip.Portal>
            </Tooltip.Root>
        </Tooltip.Provider>
    );
}
