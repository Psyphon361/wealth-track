"use client";

import { usePrivacyHidden } from "@/lib/privacy";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Plus, X } from "lucide-react";
import {
  functionalUpdate,
  useTable,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import { TopProgress } from "@/components/analytics/top-progress";
import { cn } from "@/lib/utils";
import { TableSkeleton } from "@/components/portfolio/grid/data-table";
import {
  FacetedFilter,
  type FacetOption,
} from "@/components/portfolio/grid/faceted-filter";
import { gridFeatures } from "@/components/portfolio/grid/features";
import { sortAria } from "@/components/portfolio/grid/column-header";
import { Pagination } from "@/components/portfolio/grid/pagination";
import { SearchInput } from "@/components/portfolio/grid/toolbar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { todayISO } from "@/components/forms/schema";
import { titleCase } from "@/components/forms/fields";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDate, formatINRWhole } from "@/lib/format";
import {
  ADD_SIP_HREF,
  DEFAULT_SIP_SORT,
  SIP_SORT_KEYS,
  STATUS_LABELS,
  countdownText,
  filterSips,
  isNextSkipped,
  ordinal,
  platformLabel,
  shortDate,
  sipSummary,
  sortSips,
  summaryLine,
  type SipSortKey,
} from "@/lib/sip";
import type { Sip, SipStatus } from "@/lib/types";
import { SipActions } from "./sip-actions";
import { SipBadge } from "./sip-badge";
import { createSipColumns, sipColumnLabels } from "./sip-grid-config";
import { useSips } from "./use-sips";

const LABEL =
  "text-[11px] font-medium tracking-wider text-muted-foreground uppercase";

const PAGE_SIZE = 10;

const CARD = "rounded-xl border bg-card/40 p-3.5";

const STATUSES: SipStatus[] = ["active", "paused", "stopped"];

function isSortKey(id: string): id is SipSortKey {
  return (SIP_SORT_KEYS as readonly string[]).includes(id);
}

/** A two-row mobile summary and the compact desktop summary strip. */
function SipSummaryStrip({ sips }: { sips: Sip[] }) {
  const summary = sipSummary(sips);
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <dl className="grid w-full grid-cols-2 items-center gap-x-3 gap-y-2 rounded-xl border bg-card/40 p-3.5 text-[13.5px] md:flex md:w-auto md:flex-wrap md:items-baseline md:gap-x-5 md:gap-y-1 md:rounded-none md:border-0 md:bg-transparent md:p-0">
        <div className="min-w-0 md:flex md:items-baseline md:gap-1.5">
          <dt className={LABEL}>Monthly SIPs</dt>
          <dd className="num font-medium wrap-anywhere">
            {formatINRWhole(summary.monthly)}
          </dd>
        </div>
        <div className="num text-xs text-muted-foreground md:text-[13.5px]">
          {summaryLine(summary)}
        </div>
        <div className="min-w-0 border-t border-border/50 pt-2 md:flex md:items-baseline md:gap-1.5 md:border-0 md:pt-0">
          <dt className={LABEL}>Invested via SIPs</dt>
          <dd className="num wrap-anywhere">
            {formatINRWhole(summary.invested)}
          </dd>
        </div>
        <div className="min-w-0 border-t border-border/50 pt-2 md:flex md:items-baseline md:gap-1.5 md:border-0 md:pt-0">
          <dt className={LABEL}>Instalments added</dt>
          <dd className="num">{summary.instalments}</dd>
        </div>
      </dl>
      <Link
        href={ADD_SIP_HREF}
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        <Plus aria-hidden />
        Start a SIP
      </Link>
    </div>
  );
}

function SipEmpty({ noneYet, reset }: { noneYet: boolean; reset: () => void }) {
  return noneYet ? (
    <div className="flex flex-col items-center gap-3">
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">No SIPs yet</p>
        <p className="text-[13.2px]">
          Start one and its monthly instalments are added to your fund
          automatically.
        </p>
      </div>
      <Link href={ADD_SIP_HREF} className={buttonVariants({ size: "sm" })}>
        <Plus aria-hidden />
        Start a SIP
      </Link>
    </div>
  ) : (
    <>
      <p>No SIPs match your filters.</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3"
        onClick={reset}
      >
        Reset
      </Button>
    </>
  );
}

function MobileSipCard({
  sip,
  today,
  onChanged,
}: {
  sip: Sip;
  today: string;
  onChanged: () => void;
}) {
  const platform = platformLabel(sip.platform);
  const nextDate = sip.status === "active" ? sip.next_date : null;
  return (
    <div className={CARD}>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0 space-y-1 leading-tight">
          <div className="font-medium wrap-anywhere">
            {sip.mutual_fund_id != null ? (
              <Link
                href={`/portfolio/mf/${sip.mutual_fund_id}`}
                className="underline-offset-3 hover:underline"
              >
                {sip.fund_name}
              </Link>
            ) : (
              <span>{sip.fund_name}</span>
            )}
          </div>
          {platform ? (
            <div className="text-xs text-muted-foreground wrap-anywhere">
              {platform}
            </div>
          ) : null}
          <SipBadge status={sip.status} />
        </div>
        <div className="flex max-w-1/2 shrink-0 items-start gap-1.5">
          <span className="num min-w-0 text-right font-medium wrap-anywhere">
            {formatINRWhole(sip.amount)}
            <span className="text-xs font-normal text-muted-foreground">/mo</span>
          </span>
          <SipActions sip={sip} onChanged={onChanged} />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border/50 pt-2 text-xs text-muted-foreground">
        <div className="min-w-0 wrap-anywhere">
          <span className="num">{ordinal(sip.day_of_month)} of every month</span>
          {nextDate ? (
            isNextSkipped(sip) ? (
              <div className="num text-amber-300">
                Skipping {shortDate(nextDate)}
              </div>
            ) : (
              <div className="num">
                Next {formatDate(nextDate)} · {countdownText(nextDate, today)}
              </div>
            )
          ) : null}
        </div>
        <span className="num ml-auto min-w-0 text-right wrap-anywhere">
          {sip.instalments_added} added · {formatINRWhole(sip.invested_via_sip)}
        </span>
      </div>
    </div>
  );
}

function SipGridSkeleton() {
  return (
    <>
      <div className="hidden md:block">
        <TableSkeleton />
      </div>
      <div className="space-y-2 md:hidden" aria-busy="true" aria-label="Loading…">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className={CARD}>
            <div className="flex justify-between gap-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-4 w-1/3" />
            </div>
            <Skeleton className="mt-2 h-5 w-1/4" />
            <div className="mt-2 flex justify-between gap-2 border-t pt-2">
              <Skeleton className="h-3 w-2/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function SipTable({
  sips,
  today,
  onChanged,
  reloading,
}: {
  sips: Sip[];
  today: string;
  onChanged: () => void;
  reloading: boolean;
}) {
  const mobile = useIsMobile();
  const [q, setQ] = useState("");
  const [statuses, setStatuses] = useState<SipStatus[]>([]);
  const [sort, setSort] = useState<{ id: SipSortKey; desc: boolean }>({
    id: DEFAULT_SIP_SORT,
    desc: false,
  });
  const [page, setPage] = useState(1);

  const columns = useMemo(
    () => createSipColumns({ today, onChanged }),
    [today, onChanged],
  );

  const filtered = useMemo(
    () => filterSips(sips, q, statuses),
    [sips, q, statuses],
  );
  const sorted = useMemo(
    () => sortSips(filtered, sort.id, sort.desc),
    [filtered, sort],
  );
  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const pageIndex = Math.min(page, pageCount) - 1;
  const items = useMemo(
    () => sorted.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE),
    [sorted, pageIndex],
  );

  const sorting = useMemo<SortingState>(
    () => [{ id: sort.id, desc: sort.desc }],
    [sort],
  );
  const pagination = useMemo<PaginationState>(
    () => ({ pageIndex, pageSize: PAGE_SIZE }),
    [pageIndex],
  );
  const state = useMemo(() => ({ sorting, pagination }), [sorting, pagination]);

  const table = useTable({
    features: gridFeatures,
    columns,
    data: items,
    getRowId: (row) => String(row.id),
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    rowCount: sorted.length,
    state,
    onSortingChange: (updater) => {
      const next = functionalUpdate(updater, sorting)[0];
      setSort(
        next && isSortKey(next.id)
          ? { id: next.id, desc: next.desc }
          : { id: DEFAULT_SIP_SORT, desc: false },
      );
      setPage(1);
    },
    onPaginationChange: (updater) => {
      setPage(functionalUpdate(updater, pagination).pageIndex + 1);
    },
  });

  const counts = useMemo(() => {
    const map = new Map<SipStatus, number>();
    for (const s of sips) map.set(s.status, (map.get(s.status) ?? 0) + 1);
    return map;
  }, [sips]);
  const statusOptions: FacetOption<SipStatus>[] = STATUSES.filter(
    (s) => counts.has(s) || statuses.includes(s),
  ).map((s) => ({
    value: s,
    label: STATUS_LABELS[s],
    count: counts.get(s) ?? 0,
  }));

  const hasFilters = q.trim() !== "" || statuses.length > 0;
  function reset() {
    setQ("");
    setStatuses([]);
    setPage(1);
  }

  const rows = table.getRowModel().rows;
  const visibleCount = table.getVisibleLeafColumns().length;

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <SearchInput
          value={q}
          placeholder={mobile ? "Search…" : "Search SIPs…"}
          className="min-w-20 flex-1 md:w-64 md:flex-none"
          label="Search SIPs"
          onSearch={(next) => {
            setQ(next);
            setPage(1);
          }}
        />
        <div className="shrink-0 md:hidden">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  aria-label="Sort SIPs"
                />
              }
            >
              <ArrowUpDown aria-hidden />
              Sort
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {SIP_SORT_KEYS.map((id) => {
                const active = sorting[0]?.id === id;
                const desc = active && sorting[0].desc;
                return (
                  <DropdownMenuItem
                    key={id}
                    onClick={() => table.setSorting([{ id, desc: active && !desc }])}
                  >
                    {titleCase(sipColumnLabels[id])}
                    {active ? (
                      desc ? (
                        <ArrowDown className="ml-auto" aria-label="Descending" />
                      ) : (
                        <ArrowUp className="ml-auto" aria-label="Ascending" />
                      )
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <FacetedFilter
          title="Status"
          options={statusOptions}
          selected={statuses}
          onChange={(next) => {
            setStatuses(next);
            setPage(1);
          }}
        />
        {hasFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-[12.5px]"
            onClick={reset}
          >
            <X aria-hidden />
            Reset
          </Button>
        ) : null}
      </div>

      <div
        className="relative hidden min-w-0 overflow-hidden rounded-xl border md:block"
        aria-busy={reloading}
      >
        <TopProgress active={reloading} />
        <Table className={cn("transition-opacity", reloading && "opacity-60")}>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    aria-sort={
                      header.column.getCanSort()
                        ? sortAria(header.column.getIsSorted())
                        : undefined
                    }
                    className="h-9 text-[11px] tracking-wider text-muted-foreground uppercase"
                  >
                    {header.isPlaceholder ? null : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={visibleCount}
                  className="py-12 text-center text-muted-foreground"
                >
                  <SipEmpty noneYet={sips.length === 0} reset={reset} />
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="relative min-w-0 md:hidden" aria-busy={reloading}>
        <TopProgress active={reloading} />
        <div
          className={cn("space-y-2 transition-opacity", reloading && "opacity-60")}
        >
          {rows.length === 0 ? (
            <div className={cn(CARD, "py-10 text-center text-muted-foreground")}>
              <SipEmpty noneYet={sips.length === 0} reset={reset} />
            </div>
          ) : (
            rows.map((row) => (
              <MobileSipCard
                key={row.id}
                sip={row.original}
                today={today}
                onChanged={onChanged}
              />
            ))
          )}
        </div>
      </div>

      <Pagination table={table} />
    </div>
  );
}

/** The SIPs view on /portfolio/mf: compact summary, then the SIPs in the standard holdings grid. */
export function SipGrid() {
  usePrivacyHidden();
  const { sips, error, reloading, reload, retry } = useSips();
  const [today] = useState(todayISO);

  if (error && !sips) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 p-4">
        <div>
          <p className="text-[13.5px] font-medium text-destructive">
            {error.message}
          </p>
          {error.description ? (
            <p className="text-[13.5px] text-muted-foreground">
              {error.description}
            </p>
          ) : null}
        </div>
        <Button variant="outline" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  }

  if (!sips) return <SipGridSkeleton />;

  return (
    <div className="space-y-3">
      <div
        className={cn("transition-opacity", reloading && "opacity-60")}
        aria-busy={reloading}
      >
        <SipSummaryStrip sips={sips} />
      </div>
      <SipTable
        sips={sips}
        today={today}
        onChanged={reload}
        reloading={reloading}
      />
    </div>
  );
}
