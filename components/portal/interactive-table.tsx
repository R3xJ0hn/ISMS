"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState, type Key, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/portal/search-field";
import { PortalTable, type PortalTableColumn } from "./data-table";
import { PortalEmptyState } from "./page-header";
import { cn } from "@/lib/utils";
import { defaultPageSize, filterTableRows, paginateTableRows, sortTableRows, type TableSortDirection, type TableSortValue } from "@/lib/table";

export type InteractiveTableColumn<T> = PortalTableColumn<T> & {
  sortValue?: (row: T) => TableSortValue;
  sortLabel?: string;
  headerActions?: ReactNode;
};

type TableSort = { column: string; direction: TableSortDirection };

export type TableGrouping<T> = {
  key: (row: T) => string;
  label: (row: T) => ReactNode;
  compare: (left: T, right: T) => number;
};

export function InteractivePortalTable<T>({
  rows, columns, rowKey, searchValue, searchLabel = "Search table", searchPlaceholder = "Search...",
  initialSort, className, cellClassName, searchContainerClassName, rowLabel = "records", emptyTitle = "No records found",
  emptyDescription = "Records will appear here when they are available.", toolbarControls,
  toolbarLayout = "wrap", resetKey, resetBehavior = "all", grouping, sortSelectClassName,
}: {
  rows: T[];
  columns: InteractiveTableColumn<T>[];
  rowKey: (row: T, index: number) => Key;
  searchValue: (row: T) => string;
  searchLabel?: string;
  searchPlaceholder?: string;
  searchContainerClassName?: string;
  initialSort?: TableSort;
  className?: string;
  cellClassName?: string;
  rowLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  toolbarControls?: ReactNode;
  toolbarLayout?: "wrap" | "single-row";
  resetKey?: string;
  resetBehavior?: "all" | "page";
  grouping?: TableGrouping<T>;
  sortSelectClassName?: string;
}) {
  const inputId = useId();
  const pageSizeId = useId();
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<TableSort | undefined>(initialSort);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [previousResetKey, setPreviousResetKey] = useState(resetKey);

  useLayoutEffect(() => {
    scrollAreaRef.current?.scrollTo({ top: 0 });
  }, [resetKey]);

  // Keep the toolbar mounted so filter focus and scroll position survive resets.
  if (previousResetKey !== resetKey) {
    setPreviousResetKey(resetKey);
    setPage(0);
    if (resetBehavior === "all") {
      setQuery("");
      setSort(initialSort);
      setPageSize(defaultPageSize);
    }
  }

  const sortedRows = useMemo(() => {
    const filtered = filterTableRows(rows, query, searchValue);
    const column = columns.find((item) => item.header === sort?.column);
    const sorted = column?.sortValue && sort ? sortTableRows(filtered, column.sortValue, sort.direction) : filtered;
    // Keep the requested groups together while retaining the chosen sort within each group.
    return grouping ? [...sorted].sort(grouping.compare) : sorted;
  }, [rows, query, searchValue, columns, sort, grouping]);
  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    if (grouping) for (const row of sortedRows) {
      const key = grouping.key(row);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [sortedRows, grouping]);
  const pagination = paginateTableRows(sortedRows, page, pageSize);

  function changePage(nextPage: number) {
    setPage(nextPage);
    scrollAreaRef.current?.scrollTo({ top: 0 });
  }

  const sortableColumns = columns.map((column): PortalTableColumn<T> => {
    if (!column.sortValue) return column;
    const active = sort?.column === column.header;
    const ascending = active && sort.direction === "asc";
    const Icon = active ? ascending ? ArrowUp : ArrowDown : ArrowUpDown;
    const sortButton = (
      <button
        type="button"
        aria-label={`Sort by ${column.header} ${ascending ? "descending" : "ascending"}`}
        className="flex w-full items-center gap-2 whitespace-nowrap rounded-sm text-left uppercase transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => {
          setSort({ column: column.header, direction: ascending ? "desc" : "asc" });
          changePage(0);
        }}
      >
        {column.headerContent ?? column.header}<Icon className="size-3.5 shrink-0" aria-hidden="true" />
      </button>
    );
    return {
      ...column,
      sortDirection: active ? ascending ? "ascending" : "descending" : "none",
      headerContent: column.headerActions ? (
        <div className="flex items-center justify-between gap-1">
          {sortButton}
          {column.headerActions}
        </div>
      ) : sortButton,
    };
  });

  return (
    <>
      <div className={toolbarLayout === "single-row" ? "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-border p-4 @4xl:flex" : "flex flex-wrap items-center justify-between gap-3 border-b border-border p-4"}>
        <div className={cn(
          "relative w-full",
          toolbarLayout === "single-row"
            ? `min-w-0 @4xl:w-56 @4xl:shrink-0 ${sortSelectClassName ? "" : "col-span-2"}`
            : toolbarControls ? "min-w-0 sm:w-auto sm:min-w-56 sm:max-w-md sm:flex-1" : "sm:max-w-sm",
          searchContainerClassName,
        )}>
          <SearchField label={searchLabel} placeholder={searchPlaceholder} value={query}
            onChange={(value) => { setQuery(value); changePage(0); }} />
        </div>
        {toolbarControls ?? <p className="text-xs text-muted-foreground">Click a column heading to sort.</p>}
        {sortSelectClassName && <div data-table-sort className={sortSelectClassName}>
          <label htmlFor={`${inputId}-sort`} className="sr-only">Sort {rowLabel}</label>
          <select id={`${inputId}-sort`} value={sort ? JSON.stringify(sort) : ""}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onChange={(event) => { setSort(JSON.parse(event.target.value) as TableSort); changePage(0); }}>
            {!sort && <option value="" disabled>Sort by...</option>}
            {columns.filter((column) => column.sortValue).flatMap((column) => (["asc", "desc"] as const).map((direction) => (
              <option key={`${column.header}-${direction}`} value={JSON.stringify({ column: column.header, direction })}>{column.sortLabel ?? column.header} {direction === "asc" ? "↑" : "↓"}</option>
            )))}
          </select>
        </div>}
      </div>
      <PortalTable
        rows={pagination.rows} columns={sortableColumns} rowKey={rowKey} className={className} cellClassName={cellClassName}
        scrollAreaRef={scrollAreaRef} scrollAreaLabel={`${rowLabel} table`} scrollAreaClassName="max-h-[min(60vh,36rem)] overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:outline-ring" stickyHeader
        rowGroup={grouping ? (row) => ({ key: grouping.key(row), label: grouping.label(row), count: groupCounts.get(grouping.key(row)) ?? 0 }) : undefined}
        rowLabel={rowLabel}
        emptyState={<PortalEmptyState title={rows.length ? "No matches found" : emptyTitle} description={rows.length ? "Try another search or clear the search field." : emptyDescription} />}
      />
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border p-4">
        <p role="status" className="text-sm text-muted-foreground">
          Showing {pagination.start}–{pagination.end} of {pagination.total} {rowLabel}
          {query.trim() && ` (filtered from ${rows.length})`}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor={pageSizeId} className="text-sm text-muted-foreground">Rows per page</label>
            <select id={pageSizeId} value={pageSize} className="h-9 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" onChange={(event) => { setPageSize(Number(event.target.value)); changePage(0); }}>
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </div>
          {pagination.pageCount > 1 && (
            <nav aria-label="Table pagination" className="flex items-center gap-2">
              <Button type="button" variant="outline" size="icon-sm" aria-label="Previous page" disabled={pagination.page === 0} onClick={() => changePage(pagination.page - 1)}><ChevronLeft /></Button>
              <span className="whitespace-nowrap text-sm">Page {pagination.page + 1} of {pagination.pageCount}</span>
              <Button type="button" variant="outline" size="icon-sm" aria-label="Next page" disabled={pagination.page === pagination.pageCount - 1} onClick={() => changePage(pagination.page + 1)}><ChevronRight /></Button>
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
