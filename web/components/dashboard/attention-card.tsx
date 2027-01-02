"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Calendar, Loader2, TriangleAlert } from "lucide-react";
import { AssetTypeIcon } from "@/components/asset-type-icon";
import { UpdateValueDialog } from "@/components/portfolio/update-value-dialog";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { apiGet } from "@/lib/api";
import { getAssetEntry } from "@/lib/asset-catalog";
import {
  actionCount,
  attentionTotal,
  cappedCountText,
  dueText,
  holdingHref,
  lastUpdatedText,
  maturingAmountText,
  maturingLine,
  maturingSumText,
  rateText,
  sipHref,
  sipsStripText,
  sipsSumText,
  staleStripText,
} from "@/lib/attention";
import { formatINR } from "@/lib/format";
import { notify } from "@/lib/notify";
import type {
  Attention,
  AttentionStale,
  AssetType,
  HoldingDetailResponse,
  HoldingRow,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/** Maturities, stale balances and SIPs due soon. Hidden when there is nothing. */
export function AttentionCard({
  attention,
  onChanged,
}: {
  attention: Attention;
  onChanged: () => void;
}) {
  const total = attentionTotal(attention);
  if (total === 0) return null;

  return <AttentionStrip attention={attention} onChanged={onChanged} total={total} />;
}

function AttentionStrip({
  attention,
  onChanged,
  total,
}: {
  attention: Attention;
  onChanged: () => void;
  total: number;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [updating, setUpdating] = useState<{ item: AttentionStale; row: HoldingRow } | null>(null);
  const sheetOpenRef = useRef(false);
  const fetchGenRef = useRef(0);
  const hasAction = actionCount(attention) > 0;
  const maturingSum = maturingSumText(attention.maturing, attention.counts.maturing);
  const sipSum = sipsSumText(attention.sips, attention.counts.sips);
  const segments: Array<{ key: string; node: React.ReactNode }> = [];

  if (attention.counts.maturing > 0) {
    const single = attention.counts.maturing === 1 ? attention.maturing[0] : undefined;
    const label = single
      ? single.days_left <= 0
        ? "1 maturing today"
        : `1 maturing in ${single.days_left}d`
      : `${attention.counts.maturing} maturing`;
    segments.push({
      key: "maturing",
      node: (
        <button
          type="button"
          onClick={() => handleSheetOpenChange(true)}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <TriangleAlert className="size-4 shrink-0 text-amber-500 dark:text-amber-400" aria-hidden="true" />
          <span className="font-medium text-amber-600 dark:text-amber-300">{label}</span>
          {maturingSum ? (
            <>
              <span className="font-normal text-muted-foreground" aria-hidden="true">·</span>
              <span className="num font-medium text-foreground">{maturingSum}</span>
            </>
          ) : null}
        </button>
      ),
    });
  }

  if (attention.counts.stale > 0) {
    const label = staleStripText(attention.counts.stale);
    if (label) {
      segments.push({
        key: "stale",
        node: (
          <button
            type="button"
            onClick={() => handleSheetOpenChange(true)}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TriangleAlert className="size-4 shrink-0 text-amber-500 dark:text-amber-400" aria-hidden="true" />
            <span className="font-medium text-amber-600 dark:text-amber-300">{label}</span>
          </button>
        ),
      });
    }
  }

  if (attention.counts.sips > 0) {
    const label = sipsStripText(attention.sips, attention.counts.sips);
    if (label) {
      segments.push({
        key: "sips",
        node: (
          <button
            type="button"
            onClick={() => handleSheetOpenChange(true)}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Calendar className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>
              {label}
              {sipSum ? (
                <>
                  {" ("}
                  <span className="num font-medium text-foreground">{sipSum}</span>
                  {")"}
                </>
              ) : null}
            </span>
          </button>
        ),
      });
    }
  }

  function handleSheetOpenChange(open: boolean) {
    sheetOpenRef.current = open;
    setSheetOpen(open);
    if (!open) {
      fetchGenRef.current += 1;
      setLoadingKey(null);
      setUpdating(null);
    }
  }

  async function openUpdate(item: AttentionStale) {
    const gen = ++fetchGenRef.current;
    setLoadingKey(`${item.type}-${item.id}`);
    try {
      const res = await apiGet<HoldingDetailResponse>(`/holdings/${item.type}/${item.id}`);
      if (gen !== fetchGenRef.current || !sheetOpenRef.current) return;
      setUpdating({ item, row: res.item });
    } catch (e) {
      if (gen === fetchGenRef.current && sheetOpenRef.current) notify.error(e);
    } finally {
      if (gen === fetchGenRef.current) setLoadingKey(null);
    }
  }

  return (
    <Sheet open={sheetOpen} onOpenChange={handleSheetOpenChange}>
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs sm:flex-wrap">
        <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 sm:flex-initial sm:gap-x-3.5 sm:gap-y-1.5">
          {segments.map((segment, index) => (
            <span key={segment.key} className="inline-flex min-w-0 items-center gap-x-3.5">
              {index > 0 ? <span aria-hidden="true" className="hidden sm:inline text-border">|</span> : null}
              {segment.node}
            </span>
          ))}
        </div>
        <SheetTrigger className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-sm text-xs font-medium text-primary hover:underline whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="sm:hidden">View</span>
          <span className="hidden sm:inline">View upcoming</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </SheetTrigger>
      </div>
      <SheetContent
        side="right"
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-[420px] data-[nested-dialog-open]:pointer-events-none flex flex-col gap-0 p-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="border-b border-border px-4 py-3.5 pr-10">
          <SheetTitle>{hasAction ? "Upcoming & Action Needed" : "Upcoming"}</SheetTitle>
          <SheetDescription className="num">{total} {total === 1 ? "item" : "items"}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto overscroll-y-contain px-4 py-4 space-y-5">
          {attention.counts.maturing > 0 ? (
            <MaturingGroup rows={attention.maturing} count={attention.counts.maturing} />
          ) : null}
          {attention.counts.stale > 0 ? (
            <StaleGroup
              rows={attention.stale}
              count={attention.counts.stale}
              loadingKey={loadingKey}
              onUpdate={openUpdate}
            />
          ) : null}
          {attention.counts.sips > 0 ? (
            <SipGroup rows={attention.sips} count={attention.counts.sips} />
          ) : null}
        </div>
      </SheetContent>
      <UpdateValueDialog
        type={updating?.item.type ?? "cash"}
        row={updating?.row ?? null}
        name={updating?.item.name ?? ""}
        onClose={() => setUpdating(null)}
        onSaved={onChanged}
      />
    </Sheet>
  );
}

function Group<T>({
  title,
  count,
  rows,
  render,
  sum,
  scheduled = false,
}: {
  title: string;
  count: number;
  rows: T[];
  render: (row: T) => React.ReactNode;
  sum?: string | null;
  scheduled?: boolean;
}) {
  const capped = cappedCountText(rows.length, count);
  const Icon = scheduled ? Calendar : TriangleAlert;
  return (
    <section className="min-w-0 space-y-1.5" aria-label={title}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="flex items-center gap-1.5 text-xs font-medium">
          <Icon className={cn("size-3.5 shrink-0", scheduled ? "text-muted-foreground" : "text-amber-600 dark:text-amber-300")} aria-hidden="true" />
          <span>{title} · <span className="num">{count}</span></span>
        </h3>
        {sum ? <span className="num ml-auto text-right text-xs font-medium">{sum}</span> : null}
      </div>
      {capped ? <p className="num text-xs text-muted-foreground">{capped}</p> : null}
      <ul className="flex flex-col divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60 bg-card">
        {rows.map(render)}
      </ul>
    </section>
  );
}

const ROW = "flex items-center gap-2.5 px-3 py-2 text-[13.5px]";
const NAME = "block truncate font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm";
const SUB = "num block whitespace-normal text-xs text-muted-foreground";

function TypeIcon({ type }: { type: AssetType }) {
  const entry = getAssetEntry(type);
  return entry ? <AssetTypeIcon icon={entry.icon} /> : null;
}

function MaturingGroup({
  rows,
  count,
}: {
  rows: Attention["maturing"];
  count: number;
}) {
  return (
    <Group
      title="Maturing Soon"
      count={count}
      rows={rows}
      sum={maturingSumText(rows, count)}
      render={(r) => {
        const rate = rateText(r.rate);
        return (
          <li key={`${r.type}-${r.id}`} className={ROW}>
            <TypeIcon type={r.type} />
            <span className="min-w-0 flex-1">
              <Link href={holdingHref(r.type, r.id)} className={NAME}>
                {r.name}
              </Link>
              <span className={SUB}>{maturingLine(r.date, r.days_left)}</span>
            </span>
            <span className="num shrink-0 text-right">
              {maturingAmountText(r.amount, r.approximate)}
              {rate ? (
                <span className="block text-xs text-muted-foreground">{rate}</span>
              ) : null}
            </span>
          </li>
        );
      }}
    />
  );
}

function StaleGroup({
  rows,
  count,
  loadingKey,
  onUpdate,
}: {
  rows: AttentionStale[];
  count: number;
  loadingKey: string | null;
  onUpdate: (item: AttentionStale) => void;
}) {
  return (
    <Group
      title="Stale Balances"
      count={count}
      rows={rows}
      render={(r) => {
        const key = `${r.type}-${r.id}`;
        const busy = loadingKey === key;
        return (
          <li key={key} className={ROW}>
            <TypeIcon type={r.type} />
            <span className="min-w-0 flex-1">
              <Link href={holdingHref(r.type, r.id)} className={NAME}>
                {r.name}
              </Link>
              <span className={SUB}>{lastUpdatedText(r.as_of)}</span>
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={loadingKey !== null}
              focusableWhenDisabled={busy}
              onClick={() => onUpdate(r)}
              aria-label={`Update ${r.name}`}
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
              {busy ? "Loading…" : "Update"}
            </Button>
          </li>
        );
      }}
    />
  );
}

function SipGroup({ rows, count }: { rows: Attention["sips"]; count: number }) {
  return (
    <Group
      title="SIPs This Week"
      count={count}
      rows={rows}
      sum={sipsSumText(rows, count)}
      scheduled
      render={(r) => {
        const href = sipHref(r.mutual_fund_id);
        return (
          <li key={r.id} className={ROW}>
            <span className="min-w-0 flex-1">
              {href ? (
                <Link href={href} className={NAME}>
                  {r.fund_name}
                </Link>
              ) : (
                <span className="block truncate font-medium">{r.fund_name}</span>
              )}
              <span className={SUB}>{dueText(r.next_date)}</span>
            </span>
            <span className="num shrink-0 text-right">{formatINR(r.amount)}</span>
          </li>
        );
      }}
    />
  );
}
