import { useStore } from "@/store/useStore";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, Layers } from "lucide-react";
import { fmtSeconds } from "@/lib/formatters";

export function StageSelector() {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    const setSelected = useStore((s) => s.setSelectedStage);
    if (!summary) return null;
    const stages = summary.stages || [];

    const currentLabel =
        selected == null
            ? `All stages (${fmtSeconds(summary.metadata.duration_s)})`
            : (() => {
                const s = stages.find((x) => x.index === selected);
                return s ? `${s.name} · ${fmtSeconds(s.duration_s)} → ${s.target_vus} VUs` : "—";
            })();

    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <button className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border bg-[var(--color-bg-elevated)] text-sm hover:bg-[var(--color-bg-card)] transition">
                    <Layers className="w-3.5 h-3.5 text-[var(--color-text-2)]" />
                    <span>{currentLabel}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-2)]" />
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="start"
                    sideOffset={6}
                    className="min-w-[260px] rounded-lg border bg-[var(--color-bg-elevated)] p-1 shadow-xl z-50"
                >
                    <DropdownMenu.Item
                        onSelect={() => setSelected(null)}
                        className="px-3 py-2 text-sm rounded-md cursor-pointer outline-none data-[highlighted]:bg-[var(--color-bg-card)] flex justify-between"
                    >
                        <span>All stages</span>
                        <span className="text-[var(--color-text-3)] tabular">
                            {fmtSeconds(summary.metadata.duration_s)}
                        </span>
                    </DropdownMenu.Item>
                    <DropdownMenu.Separator className="my-1 border-t" />
                    {stages.map((s) => (
                        <DropdownMenu.Item
                            key={s.index}
                            onSelect={() => setSelected(s.index)}
                            className="px-3 py-2 text-sm rounded-md cursor-pointer outline-none data-[highlighted]:bg-[var(--color-bg-card)] flex justify-between gap-4"
                        >
                            <span>{s.name}</span>
                            <span className="text-[var(--color-text-3)] tabular">
                                {fmtSeconds(s.duration_s)} · {s.target_vus} VUs
                            </span>
                        </DropdownMenu.Item>
                    ))}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
