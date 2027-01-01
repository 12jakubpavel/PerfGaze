import {
    useReactTable,
    getCoreRowModel,
    getSortedRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    flexRender,
    type SortingState,
    type ColumnDef,
} from "@tanstack/react-table";
import { useState, useMemo } from "react";
import { useStore } from "@/store/useStore";
import { selectStageAggregate } from "@/lib/aggregation";
import { fmtMs, fmtPct, fmtCount } from "@/lib/formatters";
import type { EndpointStats } from "@/types/perfgaze";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";

const PAGE_SIZE = 100;

export function EndpointTable({ section }: { section?: string }) {
    const summary = useStore((s) => s.payload?.summary);
    const selected = useStore((s) => s.selectedStage);
    const [sorting, setSorting] = useState<SortingState>([{ id: "p95_ms", desc: true }]);
    const [filter, setFilter] = useState("");

    const data = useMemo(() => {
        if (!summary) return [];
        const agg = selectStageAggregate(summary, selected);
        return section ? agg.endpoints.filter((e) => e.section === section) : agg.endpoints;
    }, [summary, selected, section]);

    const columns = useMemo<ColumnDef<EndpointStats>[]>(
        () => [
            {
                accessorKey: "method",
                header: "Method",
                cell: (c) => <span className="font-mono text-[11px] text-[var(--color-text-2)]">{c.getValue<string>()}</span>,
            },
            {
                accessorKey: "url",
                header: "Endpoint",
                cell: (c) => (
                    <span className="font-mono text-[12px] truncate block max-w-[420px]" title={c.getValue<string>()}>
                        {c.getValue<string>()}
                    </span>
                ),
            },
            { accessorKey: "count", header: "Count", cell: (c) => <span className="tabular">{fmtCount(c.getValue<number>())}</span> },
            { accessorKey: "p50_ms", header: "p50", cell: (c) => <span className="tabular">{fmtMs(c.getValue<number>())}</span> },
            { accessorKey: "p95_ms", header: "p95", cell: (c) => <span className="tabular">{fmtMs(c.getValue<number>())}</span> },
            { accessorKey: "p99_ms", header: "p99", cell: (c) => <span className="tabular">{fmtMs(c.getValue<number>())}</span> },
            {
                accessorKey: "error_rate",
                header: "Errors",
                cell: (c) => {
                    const v = c.getValue<number>();
                    return <span className={`tabular ${v > 0.01 ? "text-[var(--color-err)]" : ""}`}>{fmtPct(v)}</span>;
                },
            },
        ],
        [],
    );

    const table = useReactTable({
        data,
        columns,
        state: { sorting, globalFilter: filter },
        onSortingChange: setSorting,
        onGlobalFilterChange: setFilter,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        initialState: { pagination: { pageSize: PAGE_SIZE } },
    });

    if (!summary) return null;

    const { pageIndex } = table.getState().pagination;
    const pageCount = table.getPageCount();

    return (
        <div className="card">
            <div className="flex items-center justify-between mb-3">
                <div className="text-sm font-medium">
                    {section ? `${section[0]!.toUpperCase()}${section.slice(1)} endpoints` : "Endpoints"}{" "}
                    <span className="muted text-xs">({data.length})</span>
                </div>
                <input
                    value={filter}
                    onChange={(e) => { setFilter(e.target.value); table.setPageIndex(0); }}
                    placeholder="Filter…"
                    className="px-2 py-1 text-xs rounded-md border bg-[var(--color-bg)] outline-none focus:border-[var(--color-accent)]"
                />
            </div>
            <div className="overflow-auto max-h-[480px]">
                <table className="w-full text-sm">
                    <thead className="text-xs uppercase tracking-wider muted text-left sticky top-0 bg-[var(--color-bg-elevated)]">
                        {table.getHeaderGroups().map((hg) => (
                            <tr key={hg.id}>
                                {hg.headers.map((h) => (
                                    <th
                                        key={h.id}
                                        onClick={h.column.getToggleSortingHandler()}
                                        className="py-2 px-2 cursor-pointer select-none whitespace-nowrap"
                                    >
                                        <span className="inline-flex items-center gap-1">
                                            {flexRender(h.column.columnDef.header, h.getContext())}
                                            {h.column.getIsSorted() === "asc" ? <ArrowUp className="w-3 h-3" /> :
                                                h.column.getIsSorted() === "desc" ? <ArrowDown className="w-3 h-3" /> : null}
                                        </span>
                                    </th>
                                ))}
                            </tr>
                        ))}
                    </thead>
                    <tbody>
                        {table.getRowModel().rows.map((r) => (
                            <tr key={r.id} className="border-t hover:bg-[var(--color-bg-card)] transition">
                                {r.getVisibleCells().map((c) => (
                                    <td key={c.id} className="py-2 px-2">{flexRender(c.column.columnDef.cell, c.getContext())}</td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {pageCount > 1 && (
                <div className="flex items-center justify-between pt-3 border-t mt-2 text-xs muted">
                    <span>{pageIndex * PAGE_SIZE + 1}–{Math.min((pageIndex + 1) * PAGE_SIZE, table.getFilteredRowModel().rows.length)} of {table.getFilteredRowModel().rows.length}</span>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => table.previousPage()}
                            disabled={!table.getCanPreviousPage()}
                            className="p-1 rounded hover:bg-[var(--color-bg-card)] disabled:opacity-40"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span>Page {pageIndex + 1} / {pageCount}</span>
                        <button
                            onClick={() => table.nextPage()}
                            disabled={!table.getCanNextPage()}
                            className="p-1 rounded hover:bg-[var(--color-bg-card)] disabled:opacity-40"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

