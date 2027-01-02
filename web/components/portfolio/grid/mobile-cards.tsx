"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import type { ReactTable, Row } from "@tanstack/react-table";
import { Loader2, TriangleAlert } from "lucide-react";
import { StalePill } from "@/components/portfolio/stale-pill";
import { UpdateValueDialog } from "@/components/portfolio/update-value-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  closedOnDate,
  closedStatus,
  realisedGain,
  receivedAmount,
} from "@/lib/closed";
import { formatDate, formatINR, formatPct, formatSignedINR } from "@/lib/format";
import type { AssetType, CashItem, HoldingRow, OtherItem } from "@/lib/types";
import { canUpdateValue } from "@/lib/update-value";
import { cn } from "@/lib/utils";
import { GainCell, gainTone } from "./gain-cell";
import type { GridConfig, GridFeatures } from "./types";

const cardClass = "rounded-xl border bg-card/40 p-3.5";

export function MobileCardsSkeleton() {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading…">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className={cardClass}>
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-6 w-8" />
          </div>
          <Skeleton className="mt-2 h-3 w-1/3" />
          <div className="mt-3 flex justify-between gap-2 border-t pt-2">
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ActiveFigures({ row, type }: { row: HoldingRow; type: AssetType }) {
  if (type === "cash") {
    const cash = row as CashItem;
    return (
      <>
        <span>
          Interest rate{" "}
          <span className="num">
            {cash.interest_rate == null ? "—" : formatPct(cash.interest_rate)}
          </span>
        </span>
        <span className="text-right">
          Updated <span className="num">{formatDate(cash.balance_date)}</span>
        </span>
      </>
    );
  }
  const invested =
    type === "other" ? (row as OtherItem).invested_amount : row.invested;
  return (
    <>
      <span className="min-w-0 wrap-anywhere">
        Invested{" "}
        <span className="num">{invested == null ? "—" : formatINR(invested)}</span>
      </span>
      <span className="min-w-0 text-right">
        {row.gain != null && row.gain_pct != null ? (
          <GainCell gain={row.gain} pct={row.gain_pct} wrap />
        ) : (
          "—"
        )}
      </span>
    </>
  );
}

export function MobileHoldingCards<TRow extends HoldingRow>({
  rows,
  table,
  config,
  closedTab,
  showSkeleton,
  pendingIds,
  hasFilters,
  noneYet,
  addAction,
  onReset,
}: {
  rows: Row<GridFeatures, TRow>[];
  table: ReactTable<GridFeatures, TRow>;
  config: GridConfig<TRow>;
  closedTab: boolean;
  showSkeleton: boolean;
  pendingIds: ReadonlySet<number>;
  hasFilters: boolean;
  noneYet: boolean;
  addAction: ReactNode;
  onReset: () => void;
}) {
  const [updating, setUpdating] = useState<{ row: TRow; name: string } | null>(null);
  const type = config.type;
  if (showSkeleton) return <MobileCardsSkeleton />;
  if (rows.length === 0) {
    return (
      <div className="rounded-xl border py-12 text-center text-muted-foreground">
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
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {rows.map((tableRow) => {
        const row = tableRow.original;
        const name = config.rowName(row);
        const pending = pendingIds.has(row.id);
        const actionsCell = tableRow.getAllCells().find((cell) => cell.column.id === "actions");
        const received = closedTab ? receivedAmount(row) : row.current_value;
        const status = closedTab ? closedStatus(row) : null;
        const closedOn = closedTab ? closedOnDate(row) : null;
        const gain = closedTab ? realisedGain(row) : null;
        return (
          <div
            key={row.id}
            aria-busy={pending || undefined}
            inert={pending || undefined}
            className={cn(
              cardClass,
              "relative transition-transform active:scale-[0.99] focus-within:ring-2 focus-within:ring-ring/50",
              pending && "pointer-events-none opacity-50",
            )}
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Link
                  href={`/portfolio/${type}/${row.id}`}
                  className="font-medium wrap-anywhere after:absolute after:inset-0 focus-visible:outline-none"
                >
                  {name}
                </Link>
                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground wrap-anywhere">
                  {config.detail.subtitle(row)}
                  {"stale" in row && row.stale ? (
                    canUpdateValue(type, row) ? (
                      <button
                        type="button"
                        aria-label={`Update ${name}`}
                        onClick={() => setUpdating({ row, name })}
                        className="relative z-10 -my-1.5 inline-flex min-h-10 items-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20">
                          <TriangleAlert className="size-3" aria-hidden />
                          Update
                        </span>
                      </button>
                    ) : (
                      <StalePill />
                    )
                  ) : null}
                </div>
                {status ? (
                  <Badge
                    variant={status.attention ? "outline" : "secondary"}
                    className={cn(
                      "mt-1 h-auto max-w-full whitespace-normal font-normal wrap-anywhere",
                      status.attention && "border-amber-400/50 text-amber-500",
                    )}
                  >
                    {status.label}
                  </Badge>
                ) : null}
                {pending ? (
                  <p className="mt-1 text-xs text-muted-foreground">Deleting…</p>
                ) : null}
              </div>
              <div className="min-w-0 max-w-[48%] text-right">
                {closedTab ? (
                  <div className="text-xs text-muted-foreground">Received</div>
                ) : null}
                <div className="num font-medium wrap-anywhere">
                  {received == null ? "—" : formatINR(received)}
                </div>
              </div>
              <div className="relative z-10 shrink-0">
                {pending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : actionsCell ? (
                  <table.FlexRender cell={actionsCell} />
                ) : null}
              </div>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-border/50 pt-2 text-xs text-muted-foreground">
              {closedTab ? (
                <>
                  <span>
                    Closed on{" "}
                    <span className="num">{closedOn ? formatDate(closedOn) : "—"}</span>
                  </span>
                  <span className="min-w-0 text-right wrap-anywhere">
                    Realised gain{" "}
                    <span className={cn("num", gain != null && gainTone(gain))}>
                      {gain == null ? "—" : formatSignedINR(gain)}
                    </span>
                  </span>
                </>
              ) : (
                <ActiveFigures row={row} type={type} />
              )}
            </div>
          </div>
        );
      })}
      {updating && (
        <UpdateValueDialog
          type={type}
          row={updating.row}
          name={updating.name}
          onClose={() => setUpdating(null)}
        />
      )}
    </div>
  );
}
