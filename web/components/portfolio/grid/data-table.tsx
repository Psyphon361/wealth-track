"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  functionalUpdate,
  useTable,
  type ColumnVisibilityState,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import { Loader2 } from "lucide-react";
import { TopProgress } from "@/components/analytics/top-progress";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { HoldingRow, HoldingsResponse, SortDir } from "@/lib/types";
import { sortAria } from "./column-header";
import { withClosedColumns } from "./closed-columns";
import { gridFeatures } from "./features";
import { MobileCardsSkeleton, MobileHoldingCards } from "./mobile-cards";
import { Pagination } from "./pagination";
import { Toolbar } from "./toolbar";
import type { GridConfig } from "./types";
import {
  DEFAULT_DIR,
  DEFAULT_SORT,
  hasActiveFilters,
  type FilterPatch,
  type HoldingsFilters,
} from "./use-holdings-query";

const SKELETON_ROWS = 5;
const STICKY_ACTIONS = "sticky right-0 z-10 bg-background";

const storageKey = (type: string) => `wt.portfolio.columns.${type}`;

/** Saved boolean overrides, optionally limited to this tab's hideable columns. */
function readVisibility(
  type: string,
  hideable?: ReadonlySet<string>,
): ColumnVisibilityState {
  try {
    const raw = window.localStorage.getItem(storageKey(type));
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: ColumnVisibilityState = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === "boolean" && (!hideable || hideable.has(k))) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function sameVisibility(a: ColumnVisibilityState, b: ColumnVisibilityState) {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

function writeVisibility(type: string, v: ColumnVisibilityState) {
  try {
    // The other status tab may have saved preferences for columns absent here.
    const merged = { ...readVisibility(type), ...v };
    window.localStorage.setItem(storageKey(type), JSON.stringify(merged));
  } catch {
    // storage unavailable; visibility just won't persist
  }
}

export function TableSkeleton({ mobileCards = false }: { mobileCards?: boolean } = {}) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading…">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-8 w-full sm:w-64" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-20" />
      </div>
      {mobileCards ? (
        <div className="md:hidden">
          <MobileCardsSkeleton />
        </div>
      ) : null}
      <div className={cn("rounded-xl border", mobileCards && "hidden md:block")}>
        <Skeleton className="h-9 rounded-b-none" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="border-t p-2">
            <Skeleton className="h-8" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function HoldingsGrid<TRow extends HoldingRow>({
  config,
  data,
  filters,
  fetching,
  switching,
  noneYet,
  addAction,
  onFilters,
  onReset,
  onSort,
  onPage,
  onEdit,
  onDelete,
  pendingIds,
}: {
  config: GridConfig<TRow>;
  /** Rows whose delete request is in flight: dimmed, inert, "Deleting…". */
  pendingIds: ReadonlySet<number>;
  data: HoldingsResponse<TRow>;
  filters: HoldingsFilters;
  fetching: boolean;
  /** Shown data belongs to the other status tab: show skeleton rows. */
  switching: boolean;
  /** The user has no holdings of this type at all (open or closed). */
  noneYet: boolean;
  /** Add button shown under "No {noun} yet". */
  addAction: ReactNode;
  onFilters: (patch: FilterPatch) => void;
  onReset: () => void;
  onSort: (sort: string, dir: SortDir) => void;
  onPage: (page: number) => void;
  onEdit: (row: TRow) => void;
  onDelete: (row: TRow) => void;
}) {
  const closedTab = filters.closed;
  const columns = useMemo(() => {
    const all = config.createColumns({ onEdit, onDelete });
    return closedTab ? withClosedColumns(all) : all;
  }, [config, onEdit, onDelete, closedTab]);

  const hideable = useMemo(() => {
    const hideable = new Set<string>();
    for (const col of columns) {
      const id = col.id;
      if (id && col.enableHiding !== false) hideable.add(id);
    }
    return hideable;
  }, [columns]);
  const defaults = useMemo<ColumnVisibilityState>(() => {
    const defaults: ColumnVisibilityState = {};
    for (const id of config.defaultHidden ?? []) {
      if (hideable.has(id)) defaults[id] = false;
    }
    return defaults;
  }, [config.defaultHidden, hideable]);
  const [visibility, setVisibility] = useState<ColumnVisibilityState>(defaults);

  // Apply the saved value after mount (avoids an SSR hydration mismatch).
  useEffect(() => {
    const saved = { ...defaults, ...readVisibility(config.type, hideable) };
    // Never replace state with a new-but-equal object.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisibility((prev) => (sameVisibility(prev, saved) ? prev : saved));
  }, [config.type, defaults, hideable]);

  const sorting = useMemo<SortingState>(
    () => [{ id: filters.sort, desc: filters.dir === "desc" }],
    [filters.sort, filters.dir],
  );
  const pagination = useMemo<PaginationState>(
    () => ({ pageIndex: filters.page - 1, pageSize: data.page_size }),
    [filters.page, data.page_size],
  );
  const state = useMemo(
    () => ({ sorting, pagination, columnVisibility: visibility }),
    [sorting, pagination, visibility],
  );

  const table = useTable({
    features: gridFeatures,
    columns,
    data: data.items,
    getRowId: (row) => String(row.id),
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    rowCount: data.total,
    state,
    onSortingChange: (updater) => {
      const next = functionalUpdate(updater, sorting)[0];
      if (next) onSort(next.id, next.desc ? "desc" : "asc");
      else onSort(DEFAULT_SORT, DEFAULT_DIR);
    },
    onPaginationChange: (updater) => {
      const next = functionalUpdate(updater, pagination);
      onPage(next.pageIndex + 1);
    },
    onColumnVisibilityChange: (updater) => {
      const next = functionalUpdate(updater, visibility);
      setVisibility(next);
      const toggles = Object.fromEntries(
        Object.entries(next).filter(([id, value]) =>
          hideable.has(id) && visibility[id] !== value,
        ),
      );
      writeVisibility(config.type, toggles);
    },
  });

  const rows = table.getRowModel().rows;
  const hasFilters = hasActiveFilters(filters);
  const visibleCount = table.getVisibleLeafColumns().length;
  // Old tab's rows are never shown; an empty result is never shown while a request is in flight.
  const showSkeleton = switching || (fetching && rows.length === 0);

  return (
    <div className="min-w-0 space-y-3">
      <Toolbar
        config={config}
        table={table}
        filters={filters}
        facets={data.facets}
        hasFilters={hasFilters}
        onFilters={onFilters}
        onReset={onReset}
        onSort={onSort}
        closedTab={closedTab}
      />

      <div className="relative isolate min-w-0 md:hidden" aria-busy={fetching}>
        <TopProgress active={fetching} />
        <div className={cn(
          "transition-opacity",
          fetching && !showSkeleton && "opacity-60",
        )}>
          <MobileHoldingCards
            rows={rows}
            table={table}
            config={config}
            closedTab={closedTab}
            showSkeleton={showSkeleton}
            pendingIds={pendingIds}
            hasFilters={hasFilters}
            noneYet={noneYet}
            addAction={addAction}
            onReset={onReset}
          />
        </div>
      </div>
      <div
        className="relative isolate hidden min-w-0 overflow-hidden rounded-xl border md:block"
        aria-busy={fetching}
      >
        <TopProgress active={fetching} />
        <Table
          className={cn(
            "transition-opacity",
            fetching && !showSkeleton && "opacity-60",
          )}
        >
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        header.column.getCanSort()
                          ? sortAria(header.column.getIsSorted())
                          : undefined
                      }
                      className={cn(
                        "h-9 text-[11px] tracking-wider text-muted-foreground uppercase",
                        header.column.id === "actions" && STICKY_ACTIONS,
                      )}
                    >
                      {header.isPlaceholder ? null : (
                        <table.FlexRender header={header} />
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {showSkeleton ? (
              Array.from({ length: SKELETON_ROWS }, (_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  {table.getVisibleLeafColumns().map((col) => (
                    <TableCell
                      key={col.id}
                      className={cn(col.id === "actions" && STICKY_ACTIONS)}
                    >
                      <div className="flex h-8 items-center">
                        <Skeleton className="h-4 w-full max-w-24" />
                      </div>
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={visibleCount}
                  className="py-12 text-center text-muted-foreground"
                >
                  {!hasFilters && noneYet ? (
                    <div className="flex flex-col items-center gap-3">
                      <p>No {config.noun} yet</p>
                      {addAction}
                    </div>
                  ) : !hasFilters && closedTab ? (
                    <p>No closed {config.noun}</p>
                  ) : (
                    <>
                      <p>No holdings match your filters.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={onReset}
                      >
                        Reset
                      </Button>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const pending = pendingIds.has(row.original.id);
                return (
                  <TableRow
                    key={row.id}
                    aria-busy={pending || undefined}
                    className={cn(
                      "group/holding-row",
                      pending && "pointer-events-none opacity-50",
                    )}
                  >
                    {row.getVisibleCells().map((cell) => {
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            cell.column.id === "actions" && [
                              STICKY_ACTIONS,
                              "transition-colors group-hover/holding-row:bg-[color-mix(in_oklab,var(--background),var(--muted))] group-has-aria-expanded/holding-row:bg-[color-mix(in_oklab,var(--background),var(--muted))]",
                            ],
                          )}
                        >
                          {pending && cell.column.id === "actions" ? (
                            <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
                              <Loader2 className="size-3.5 animate-spin" aria-hidden />
                              Deleting…
                            </div>
                          ) : (
                            <table.FlexRender cell={cell} />
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <Pagination table={table} />
    </div>
  );
}
