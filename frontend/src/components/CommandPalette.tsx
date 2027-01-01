import * as Dialog from "@radix-ui/react-dialog";
import { useStore } from "@/store/useStore";
import { Search } from "lucide-react";

const ACTIONS = [
    { id: "tab:business", label: "Go to Business tab", group: "Navigation" },
    { id: "tab:engineering", label: "Go to Engineering tab", group: "Navigation" },
    { id: "tab:api", label: "Go to API tab", group: "Navigation" },
    { id: "tab:pages", label: "Go to Pages tab", group: "Navigation" },
    { id: "tab:diff", label: "Go to Diff tab", group: "Navigation" },
    { id: "tab:raw", label: "Go to Raw tab", group: "Navigation" },
    { id: "theme:light", label: "Set theme: light", group: "Theme" },
    { id: "theme:dark", label: "Set theme: dark", group: "Theme" },
    { id: "theme:system", label: "Set theme: system", group: "Theme" },
];

export function CommandPalette() {
    const open = useStore((s) => s.commandOpen);
    const setOpen = useStore((s) => s.setCommandOpen);
    const setTab = useStore((s) => s.setActiveTab);
    const setTheme = useStore((s) => s.setTheme);

    const run = (id: string) => {
        if (id.startsWith("tab:")) setTab(id.slice(4));
        if (id.startsWith("theme:")) {
            const t = id.slice(6) as "light" | "dark" | "system";
            setTheme(t);
            import("@/store/useStore").then(({ applyTheme }) => applyTheme(t));
        }
        setOpen(false);
    };

    return (
        <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
                <Dialog.Content className="fixed top-[18%] left-1/2 -translate-x-1/2 z-50 w-[560px] max-w-[92vw] rounded-xl border bg-[var(--color-bg-elevated)] shadow-2xl">
                    <Dialog.Title className="sr-only">Command palette</Dialog.Title>
                    <div className="flex items-center gap-2 px-4 py-3 border-b">
                        <Search className="w-4 h-4 muted" />
                        <input
                            autoFocus
                            placeholder="Type a command…"
                            className="flex-1 bg-transparent outline-none text-sm"
                        />
                        <span className="kbd">esc</span>
                    </div>
                    <div className="max-h-80 overflow-auto py-2">
                        {ACTIONS.map((a) => (
                            <button
                                key={a.id}
                                onClick={() => run(a.id)}
                                className="w-full text-left px-4 py-2 text-sm hover:bg-[var(--color-bg-card)] flex justify-between"
                            >
                                <span>{a.label}</span>
                                <span className="muted text-xs">{a.group}</span>
                            </button>
                        ))}
                    </div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
