import type { RunSummary, StageAggregate } from "@/types/perfgaze";

/** Select the aggregate for a given stage index. -1 (or null) = overall. */
export function selectStageAggregate(
    summary: RunSummary,
    stageIndex: number | null,
): StageAggregate {
    if (stageIndex == null || stageIndex < 0) return summary.overall;
    const found = summary.per_stage.find((s) => s.stage_index === stageIndex);
    return found ?? summary.overall;
}

export function classNames(...xs: (string | false | null | undefined)[]): string {
    return xs.filter(Boolean).join(" ");
}
