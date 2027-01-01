import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PerfgazePayload } from "@/types/perfgaze";

export type Theme = "light" | "dark" | "system";

interface State {
    payload: PerfgazePayload | null;
    setPayload: (p: PerfgazePayload) => void;

    /** Selected stage. null = all stages (overall). */
    selectedStage: number | null;
    setSelectedStage: (i: number | null) => void;

    activeTab: string;
    setActiveTab: (t: string) => void;

    theme: Theme;
    setTheme: (t: Theme) => void;

    commandOpen: boolean;
    setCommandOpen: (v: boolean) => void;
}

export const useStore = create<State>()(
    persist(
        (set) => ({
            payload: null,
            setPayload: (p) => set({ payload: p }),
            selectedStage: null,
            setSelectedStage: (i) => set({ selectedStage: i }),
            activeTab: "engineering",
            setActiveTab: (t) => set({ activeTab: t }),
            theme: "system",
            setTheme: (t) => set({ theme: t }),
            commandOpen: false,
            setCommandOpen: (v) => set({ commandOpen: v }),
        }),
        {
            name: "perfgaze-ui",
            partialize: (s) => ({ theme: s.theme, activeTab: s.activeTab }),
        },
    ),
);

/** Apply theme class to <html> based on store + system preference. */
export function applyTheme(theme: Theme): void {
    if (typeof document === "undefined") return;
    const isDark =
        theme === "dark" ||
        (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", isDark);
}
