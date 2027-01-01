import { useStore } from "@/store/useStore";
import { fmtRelativeTime } from "@/lib/formatters";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { MessageSquare } from "lucide-react";

export function Annotations() {
    const summary = useStore((s) => s.payload?.summary);
    const notes = summary?.metadata.annotations ?? [];
    if (notes.length === 0) {
        return (
            <div className="card">
                <div className="text-sm font-medium mb-1 inline-flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 muted" />
                    Notes
                </div>
                <div className="muted text-xs">
                    Add a note: <code className="font-mono">perfgaze history --annotate &lt;run-id&gt; --note "After caching fix"</code>
                </div>
            </div>
        );
    }
    return (
        <div className="card">
            <div className="text-sm font-medium mb-2 inline-flex items-center gap-2">
                <MessageSquare className="w-4 h-4 muted" />
                Notes ({notes.length})
            </div>
            <div className="space-y-3">
                {notes.map((n, i) => (
                    <div key={i} className="border-l-2 pl-3 border-[var(--color-accent)]">
                        <div className="text-xs muted mb-1">
                            {n.author ? `${n.author} · ` : ""}{fmtRelativeTime(n.timestamp)}
                        </div>
                        <div className="prose prose-sm max-w-none text-[var(--color-text)]">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>{n.body}</ReactMarkdown>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
