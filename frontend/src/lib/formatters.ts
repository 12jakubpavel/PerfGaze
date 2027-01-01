export function fmtMs(v: number | null | undefined): string {
    if (v == null || Number.isNaN(v)) return "—";
    if (v >= 60_000) return `${(v / 60_000).toFixed(1)}m`;
    if (v >= 1000) return `${(v / 1000).toFixed(2)}s`;
    return `${Math.round(v)}ms`;
}

export function fmtPct(v: number | null | undefined, digits = 2): string {
    if (v == null || Number.isNaN(v)) return "—";
    return `${(v * 100).toFixed(digits)}%`;
}

export function fmtDelta(v: number, digits = 1): string {
    if (Number.isNaN(v)) return "—";
    const sign = v >= 0 ? "+" : "";
    return `${sign}${v.toFixed(digits)}%`;
}

export function fmtCount(v: number | null | undefined): string {
    if (v == null) return "—";
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return v.toLocaleString();
}

export function fmtBytes(v: number | null | undefined): string {
    if (v == null || v === 0) return "—";
    const units = ["B", "kB", "MB", "GB"];
    let i = 0;
    let x = v;
    while (x >= 1024 && i < units.length - 1) {
        x /= 1024;
        i++;
    }
    return `${x.toFixed(x < 10 ? 1 : 0)} ${units[i]}`;
}

export function fmtSeconds(v: number): string {
    if (v < 60) return `${v.toFixed(0)}s`;
    const m = Math.floor(v / 60);
    const s = Math.round(v - m * 60);
    return `${m}m ${s}s`;
}

export function fmtRelativeTime(iso: string): string {
    const t = new Date(iso).getTime();
    const delta = (Date.now() - t) / 1000;
    if (delta < 60) return `${Math.round(delta)}s ago`;
    if (delta < 3600) return `${Math.round(delta / 60)}m ago`;
    if (delta < 86400) return `${Math.round(delta / 3600)}h ago`;
    return `${Math.round(delta / 86400)}d ago`;
}
