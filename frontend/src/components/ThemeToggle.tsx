import { useStore, applyTheme } from "@/store/useStore";
import { Moon, Sun, Monitor } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";

export function ThemeToggle() {
    const theme = useStore((s) => s.theme);
    const setTheme = useStore((s) => s.setTheme);

    const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;

    return (
        <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
                <button
                    aria-label="Toggle theme"
                    className="p-2 rounded-md border hover:bg-[var(--color-bg-card)] transition"
                >
                    <Icon className="w-4 h-4" />
                </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
                <DropdownMenu.Content
                    align="end"
                    sideOffset={4}
                    className="min-w-[140px] rounded-lg border bg-[var(--color-bg-elevated)] p-1 shadow-lg z-50"
                >
                    {(["light", "dark", "system"] as const).map((t) => (
                        <DropdownMenu.Item
                            key={t}
                            onSelect={() => {
                                setTheme(t);
                                applyTheme(t);
                            }}
                            className="px-3 py-1.5 text-sm rounded-md cursor-pointer outline-none data-[highlighted]:bg-[var(--color-bg-card)] capitalize"
                        >
                            {t}
                        </DropdownMenu.Item>
                    ))}
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
}
