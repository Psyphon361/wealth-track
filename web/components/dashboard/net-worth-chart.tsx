"use client";

import { usePrivacyHidden } from "@/lib/privacy";
import { useIsMobile } from "@/hooks/use-mobile";

import { useEffect, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Loader2, Maximize2, X } from "lucide-react";
import { toApiMessage } from "@/lib/api";
import { formatDateShortMonth as formatDate } from "@/lib/chart-ticks";
import { pickTicks, tickLabel } from "@/lib/chart-ticks";
import { formatINR, formatSignedINR } from "@/lib/format";
import {
  getCachedNetWorth,
  loadNetWorth,
  prefetchNetWorth,
  subscribeNetWorth,
} from "@/lib/networth-cache";
import { formatYAxisTick, niceYAxis, rangeGrowth } from "@/lib/networth-range";
import { cn } from "@/lib/utils";
import { gainTone } from "@/components/portfolio/grid/gain-cell";
import type {
  DashboardResponse,
  NetWorthHistory,
  NetWorthRange,
} from "@/lib/types";
import { SummaryStats } from "./summary-cards";

const RANGES: { value: NetWorthRange; label: string }[] = [
  { value: "1m", label: "1M" },
  { value: "6m", label: "6M" },
  { value: "1y", label: "1Y" },
  { value: "all", label: "All" },
];
const Y_AXIS_WIDTH = 56;

const config = {
  current: { label: "Current", color: "var(--gain)" },
  invested: { label: "Invested", color: "var(--muted-foreground)" },
} satisfies ChartConfig;

type ErrorState = {
  range: NetWorthRange;
  message: string;
  description: string;
} | null;

export function NetWorthChart({ data }: { data: DashboardResponse }) {
  usePrivacyHidden();
  const isMobile = useIsMobile();
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [range, setRange] = useState<NetWorthRange>("1y");
  const [last, setLast] = useState<NetWorthHistory | null>(null);
  const [errorState, setErrorState] = useState<ErrorState>(null);
  const [, setVersion] = useState(0);
  const [fullScreen, setFullScreen] = useState(false);

  useEffect(
    () => subscribeNetWorth(() => setVersion((v) => v + 1)),
    [],
  );

  const cached = getCachedNetWorth(range) ?? null;
  // Remember the last chart shown so it stays (dimmed) while a new range loads.
  if (cached && cached !== last) setLast(cached);

  const hasCached = cached !== null;
  const version = cached; // changes when the cache entry is replaced

  useEffect(() => {
    let cancelled = false;
    loadNetWorth(range)
      .then(() => {
        if (!cancelled) setErrorState(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setErrorState({ range, ...toApiMessage(err) });
      });
    return () => {
      cancelled = true;
    };
    // Re-run when the cache entry for this range appears or is cleared.
  }, [range, hasCached, version]);

  useEffect(() => {
    if (hasCached) {
      void prefetchNetWorth(RANGES.map((r) => r.value));
    }
  }, [hasCached]);

  const shown = cached ?? last;
  const [scrubContext, setScrubContext] = useState({
    range,
    points: shown?.points,
    fullScreen,
    isMobile,
  });
  if (
    scrubContext.range !== range ||
    scrubContext.points !== shown?.points ||
    scrubContext.fullScreen !== fullScreen ||
    scrubContext.isMobile !== isMobile
  ) {
    setScrubContext({ range, points: shown?.points, fullScreen, isMobile });
    setScrubIndex(null);
  }
  const error = !cached && errorState?.range === range ? errorState : null;
  const loading = !cached && !error;

  const lastPoint = shown?.points[shown.points.length - 1];
  const up = !lastPoint || lastPoint.current >= lastPoint.invested;
  const growth = cached ? rangeGrowth(cached.points) : null;
  const growthTone = growth === null ? "" : gainTone(growth);
  const rangeLabel = RANGES.find((r) => r.value === range)?.label ?? "";
  const scrubbedPoint = isMobile && scrubIndex !== null
    ? shown?.points[scrubIndex]
    : undefined;
  const headline = formatINR(scrubbedPoint?.current ?? data.total_current);
  const growthLine = (
    <GrowthLine
      loading={loading}
      growth={growth}
      growthTone={growthTone}
      rangeLabel={rangeLabel}
    />
  );
  const readout = isMobile ? (
    <div className="min-h-5">
      {scrubbedPoint ? (
        <p className="text-xs whitespace-nowrap text-muted-foreground">
          {formatDate(scrubbedPoint.date)} · Invested{" "}
          <span className="num">{formatINR(scrubbedPoint.invested)}</span>
        </p>
      ) : growthLine}
    </div>
  ) : growthLine;

  return (
    <Card size="sm" className="px-4" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
        <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
          Net worth
        </p>
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-10 active:scale-95 md:size-7"
            aria-label="View full screen"
            onClick={() => setFullScreen(true)}
          >
            <Maximize2 />
          </Button>
          <RangeToggle range={range} loading={loading} onChange={setRange} />
        </div>
      </div>

      <p className="num text-2xl font-semibold whitespace-nowrap">
        {headline}
      </p>

      <SummaryStats data={data} />

      {readout}

      <ChartBody
        shown={shown}
        error={error}
        loading={loading}
        up={up}
        isMobile={isMobile}
        scrubIndex={scrubIndex}
        onScrubChange={setScrubIndex}
      />

      <Dialog open={fullScreen} onOpenChange={setFullScreen}>
        <DialogContent
          showCloseButton={false}
          className="flex h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-none flex-col gap-3 rounded-2xl border border-border p-5 shadow-2xl ring-0 sm:max-w-none md:h-[85dvh] md:w-[85vw] md:max-w-none md:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <DialogTitle className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Net worth
            </DialogTitle>
            <div className="flex items-center gap-2">
              <RangeToggle
                range={range}
                loading={loading}
                onChange={setRange}
              />
              <DialogClose
                render={<Button variant="ghost" size="icon-sm" />}
              >
                <X />
                <span className="sr-only">Close</span>
              </DialogClose>
            </div>
          </div>
          <p className="num text-2xl font-semibold whitespace-nowrap">
            {headline}
          </p>
          {readout}
          <ChartBody
            shown={shown}
            error={error}
            loading={loading}
            up={up}
            isMobile={isMobile}
            scrubIndex={scrubIndex}
            onScrubChange={setScrubIndex}
            fill
          />
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function RangeToggle({
  range,
  loading,
  onChange,
}: {
  range: NetWorthRange;
  loading: boolean;
  onChange: (next: NetWorthRange) => void;
}) {
  return (
    <ToggleGroup
      size="sm"
      variant="outline"
      spacing={0}
      value={[range]}
      onValueChange={(v) => {
        const next = v[0] as NetWorthRange | undefined;
        if (next && next !== range) onChange(next);
      }}
      aria-label="Range"
    >
      {RANGES.map((r) => (
        <ToggleGroupItem key={r.value} value={r.value} className="h-10 min-w-10 text-xs md:h-7 md:min-w-7">
          {r.label}
          {loading && r.value === range && (
            <Loader2 className="size-3 animate-spin" />
          )}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function GrowthLine({
  loading,
  growth,
  growthTone,
  rangeLabel,
}: {
  loading: boolean;
  growth: number | null;
  growthTone: string;
  rangeLabel: string;
}) {
  if (loading) return <Skeleton className="h-4 w-32" />;
  if (growth === null) return null;
  return (
    <p className="text-xs whitespace-nowrap text-muted-foreground">
      Growth ({rangeLabel}){" "}
      <span className={cn("num font-medium", growthTone)}>
        {formatSignedINR(growth)}
      </span>
    </p>
  );
}

function ChartBody({
  shown,
  error,
  loading,
  up,
  isMobile,
  scrubIndex,
  onScrubChange,
  fill = false,
}: {
  shown: NetWorthHistory | null;
  error: { message: string; description: string } | null;
  loading: boolean;
  up: boolean;
  isMobile: boolean;
  scrubIndex: number | null;
  onScrubChange: (index: number | null) => void;
  fill?: boolean;
}) {
  usePrivacyHidden();
  const lastTouchEndRef = useRef(0);
  if (!shown && loading) {
    return (
      <Skeleton
        className={cn("rounded-lg", fill ? "min-h-0 flex-1" : "h-[220px]")}
      />
    );
  }
  if (error) {
    return (
      <div>
        <p className="text-[13.5px] font-medium text-destructive">{error.message}</p>
        {error.description && (
          <p className="text-xs text-muted-foreground">{error.description}</p>
        )}
      </div>
    );
  }
  if (shown && shown.points.length === 0 && loading) {
    return (
      <Skeleton
        className={cn("rounded-lg", fill ? "min-h-0 flex-1" : "h-[220px]")}
      />
    );
  }
  if (shown && shown.points.length === 0) {
    return (
      <p className="py-16 text-center text-[13.5px] text-muted-foreground">
        No history yet
      </p>
    );
  }
  if (!shown) return null;
  const yAxis = niceYAxis(shown.points);
  const rightMargin = fill ? 28 : 8;
  const pointCount = shown.points.length;
  const scrubbedPoint = isMobile && scrubIndex !== null
    ? shown.points[scrubIndex]
    : undefined;
  const clampIndex = (index: number) => Math.max(0, Math.min(pointCount - 1, index));
  const scrubTouch = (event: React.TouchEvent<HTMLDivElement>) => {
    if (pointCount === 0 || !event.touches.length) return;
    if (pointCount === 1) {
      onScrubChange(0);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const plotLeft = rect.left + Y_AXIS_WIDTH;
    const plotWidth = Math.max(1, rect.width - Y_AXIS_WIDTH - rightMargin);
    const fraction = (event.touches[0].clientX - plotLeft) / plotWidth;
    const index = Math.round(fraction * (pointCount - 1));
    onScrubChange(clampIndex(index));
  };
  return (
    <div
      className={cn(
        fill && "flex min-h-0 flex-1 flex-col",
        loading && "opacity-60 transition-opacity",
      )}
    >
      <ChartContainer
        config={config}
        className={cn(
          "w-full",
          isMobile && "touch-pan-y select-none",
          fill ? "aspect-auto min-h-0 flex-1" : "h-[220px]",
        )}
        onTouchStart={isMobile ? scrubTouch : undefined}
        onTouchMove={isMobile ? scrubTouch : undefined}
        onTouchEnd={isMobile ? () => {
          lastTouchEndRef.current = Date.now();
          onScrubChange(null);
        } : undefined}
        onTouchCancel={isMobile ? () => {
          lastTouchEndRef.current = Date.now();
          onScrubChange(null);
        } : undefined}
        onMouseLeave={isMobile ? () => onScrubChange(null) : undefined}
      >
        <AreaChart
          data={shown.points}
          margin={{ top: 8, right: rightMargin, left: 0, bottom: 0 }}
          onMouseMove={isMobile ? ({ activeTooltipIndex }) => {
            if (Date.now() - lastTouchEndRef.current < 500) return;
            if (pointCount === 0) return;
            if (pointCount === 1) {
              onScrubChange(0);
              return;
            }
            if (activeTooltipIndex == null || activeTooltipIndex === "") return;
            const index = Number(activeTooltipIndex);
            if (Number.isInteger(index)) onScrubChange(clampIndex(index));
          } : undefined}
          onMouseLeave={isMobile ? () => onScrubChange(null) : undefined}
        >
          <CartesianGrid vertical={false} strokeOpacity={0.4} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={isMobile ? 36 : 44}
            ticks={pickTicks(
              shown.points.map((p) => p.date),
              shown.range,
              isMobile ? 4 : 8,
            )}
            interval="preserveStartEnd"
            tickFormatter={(v: string) => tickLabel(v, shown.range)}
          />
          <YAxis
            width={Y_AXIS_WIDTH}
            tickLine={false}
            axisLine={false}
            domain={yAxis.domain}
            ticks={yAxis.ticks}
            tickFormatter={(v: number) => formatYAxisTick(v, yAxis.ticks)}
          />
          <ChartTooltip
            cursor={false}
            content={isMobile ? () => null : ({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as {
                date: string;
                current: number;
                invested: number;
              };
              return (
                <div className="grid gap-1 rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-md">
                  <p className="font-medium">{formatDate(p.date)}</p>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Current</span>
                    <span className="num">{formatINR(p.current)}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-muted-foreground">Invested</span>
                    <span className="num">{formatINR(p.invested)}</span>
                  </div>
                </div>
              );
            }}
          />
          <Area
            dataKey={(p: { invested: number; current: number }) => [
              p.invested,
              p.current,
            ]}
            type="monotone"
            stroke="none"
            fill={up ? "var(--gain)" : "var(--loss)"}
            fillOpacity={0.15}
            activeDot={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="current"
            type="monotone"
            stroke="var(--color-current)"
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="invested"
            type="monotone"
            stroke="var(--color-invested)"
            strokeWidth={1}
            strokeDasharray="4 3"
            dot={false}
            isAnimationActive={false}
          />
          {scrubbedPoint && (
            <ReferenceLine
              x={scrubbedPoint.date}
              stroke="var(--border)"
              strokeDasharray="3 3"
            />
          )}
        </AreaChart>
      </ChartContainer>
      <div className="flex items-center justify-center gap-4 pt-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-4 border-t-2"
            style={{ borderColor: config.current.color }}
          />
          Current
        </span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-4 border-t border-dashed"
            style={{ borderColor: config.invested.color }}
          />
          Invested
        </span>
      </div>
    </div>
  );
}
