import { useEffect, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { motion, AnimatePresence } from "framer-motion";
import { applyTheme, useStore } from "@/store/useStore";
import { readEmbeddedPayload, demoPayload } from "@/lib/data";
import { RunHeader } from "@/components/RunHeader";
import { StageSelector } from "@/components/StageSelector";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ThresholdSummary } from "@/components/ThresholdSummary";
import { BusinessTab } from "@/components/tabs/BusinessTab";
import { EngineeringTab } from "@/components/tabs/EngineeringTab";
import { ApiTab } from "@/components/tabs/ApiTab";
import { PagesTab } from "@/components/tabs/PagesTab";
import { DiffTab } from "@/components/tabs/DiffTab";
import { RawTab } from "@/components/tabs/RawTab";
import { EmptyState } from "@/components/EmptyState";
import { CommandPalette } from "@/components/CommandPalette";
import { Annotations } from "@/components/Annotations";

const TABS = [
    { id: "business", label: "Business" },
    { id: "engineering", label: "Engineering" },
    { id: "api", label: "API" },
    { id: "pages", label: "Pages" },
    { id: "diff", label: "Diff" },
    { id: "raw", label: "Raw" },
];

export default function App() {
    const payload = useStore((s) => s.payload);
    const setPayload = useStore((s) => s.setPayload);
    const theme = useStore((s) => s.theme);
    const activeTab = useStore((s) => s.activeTab);
    const setActiveTab = useStore((s) => s.setActiveTab);
    const setCommandOpen = useStore((s) => s.setCommandOpen);

    const [loading, setLoading] = useState(true);

    useEffect(() => {
        readEmbeddedPayload().then((embedded) => {
            if (embedded) {
                setPayload(embedded);
            } else if (import.meta.env.DEV) {
                setPayload(demoPayload());
            }
            setLoading(false);
        });
    }, [setPayload]);

    useEffect(() => {
        applyTheme(theme);
        const mql = window.matchMedia("(prefers-color-scheme: dark)");
        const handler = () => applyTheme(theme);
        mql.addEventListener("change", handler);
        return () => mql.removeEventListener("change", handler);
    }, [theme]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setCommandOpen(true);
            } else if (e.key === "Escape") {
                setCommandOpen(false);
            } else if (e.key === "/" && !(e.target instanceof HTMLInputElement)) {
                e.preventDefault();
                setCommandOpen(true);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [setCommandOpen]);

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-[var(--color-text-2)]">
                <svg className="animate-spin w-8 h-8 text-[var(--color-accent)]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                <span className="text-sm">Loading report data…</span>
            </div>
        </div>
    );
    if (!payload) return <EmptyState />;

    const visibleTabs = TABS.filter((t) => t.id !== "diff" || !!payload.diff);

    return (
        <div className="min-h-screen">
            <header className="glass-top sticky top-0 z-30">
                <div className="max-w-[1400px] mx-auto px-6 py-3 flex items-center gap-4">
                    <RunHeader />
                    <div className="ml-auto flex items-center gap-3">
                        <StageSelector />
                        <button
                            onClick={() => setCommandOpen(true)}
                            className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-md border bg-[var(--color-bg-elevated)] text-sm hover:bg-[var(--color-bg-card)] transition"
                        >
                            <span className="muted">Search…</span>
                            <span className="kbd">⌘K</span>
                        </button>
                        <ThemeToggle />
                    </div>
                </div>
            </header>

            <main className="max-w-[1400px] mx-auto px-6 py-6 space-y-4">
                <ThresholdSummary />

                <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
                    <Tabs.List className="flex gap-1 border-b mb-4">
                        {visibleTabs.map((t) => (
                            <Tabs.Trigger
                                key={t.id}
                                value={t.id}
                                className="px-3 py-2 text-sm rounded-t-md border-b-2 border-transparent text-[var(--color-text-2)] data-[state=active]:text-[var(--color-text)] data-[state=active]:border-[var(--color-accent)] hover:text-[var(--color-text)] transition outline-none"
                            >
                                {t.label}
                            </Tabs.Trigger>
                        ))}
                    </Tabs.List>

                    <AnimatePresence mode="wait">
                        <motion.div
                            key={activeTab}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.18 }}
                        >
                            <Tabs.Content value="business" forceMount={activeTab === "business" ? true : undefined}><BusinessTab /></Tabs.Content>
                            <Tabs.Content value="engineering" forceMount={activeTab === "engineering" ? true : undefined}><EngineeringTab /></Tabs.Content>
                            <Tabs.Content value="api" forceMount={activeTab === "api" ? true : undefined}><ApiTab /></Tabs.Content>
                            <Tabs.Content value="pages" forceMount={activeTab === "pages" ? true : undefined}><PagesTab /></Tabs.Content>
                            <Tabs.Content value="diff" forceMount={activeTab === "diff" ? true : undefined}><DiffTab /></Tabs.Content>
                            <Tabs.Content value="raw" forceMount={activeTab === "raw" ? true : undefined}><RawTab /></Tabs.Content>
                        </motion.div>
                    </AnimatePresence>
                </Tabs.Root>

                <Annotations />

                <footer className="pt-8 pb-12 text-xs muted text-center">
                    Generated by perfgaze · k6® is a registered trademark of Grafana Labs.
                    This project is independent and not endorsed by Grafana Labs.
                </footer>
            </main>

            <CommandPalette />
        </div>
    );
}
