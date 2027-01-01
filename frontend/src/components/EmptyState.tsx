import { Activity, Terminal, BookOpen } from "lucide-react";

export function EmptyState() {
    return (
        <div className="min-h-[80vh] flex items-center justify-center p-8">
            <div className="max-w-2xl w-full">
                <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 rounded-xl bg-[var(--color-accent-soft)] flex items-center justify-center">
                        <Activity className="w-5 h-5 text-[var(--color-accent)]" />
                    </div>
                    <div>
                        <div className="text-xl font-semibold">perfgaze</div>
                        <div className="text-sm muted">A premium dashboard for k6 performance test results.</div>
                    </div>
                </div>

                <div className="card mb-4">
                    <div className="text-sm font-medium mb-2">Run your first test</div>
                    <pre className="text-xs font-mono p-3 rounded-md bg-[var(--color-bg-card)] overflow-auto">
                        {`# 1. scaffold a project
perfgaze init

# 2. run k6 and open the report
perfgaze run perf-tests/example.js`}
                    </pre>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                    <a className="card hover:border-[var(--color-accent)] transition" href="https://github.com/perfgaze/perfgaze#readme" target="_blank" rel="noreferrer">
                        <BookOpen className="w-4 h-4 mb-1 text-[var(--color-accent)]" />
                        <div className="font-medium">Read the docs</div>
                        <div className="muted text-xs">Configuration reference, CI integration, FAQ.</div>
                    </a>
                    <a className="card hover:border-[var(--color-accent)] transition" href="https://k6.io/docs/" target="_blank" rel="noreferrer">
                        <Terminal className="w-4 h-4 mb-1 text-[var(--color-accent)]" />
                        <div className="font-medium">Learn k6</div>
                        <div className="muted text-xs">Stages, thresholds, tags — the building blocks.</div>
                    </a>
                    <a className="card hover:border-[var(--color-accent)] transition" href="https://github.com/perfgaze/perfgaze" target="_blank" rel="noreferrer">
                        <Activity className="w-4 h-4 mb-1 text-[var(--color-accent)]" />
                        <div className="font-medium">Sample reports</div>
                        <div className="muted text-xs">Get a feel for the dashboard.</div>
                    </a>
                </div>
            </div>
        </div>
    );
}
