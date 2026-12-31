import { TrendingDown, TrendingUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { gainTone } from "@/components/portfolio/grid/gain-cell";
import type { DetailKpi } from "@/components/portfolio/grid/types";
import { formatDate, formatINR, formatPct, formatSignedINR } from "@/lib/format";
import { xirrKpi, xirrStartDate } from "@/lib/xirr";
import { cn } from "@/lib/utils";
import type { HoldingRow } from "@/lib/types";
import { LABEL } from "./sections";

function Kpi({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card size="sm" className="min-w-0 gap-1 px-4">
      <p className={LABEL}>{label}</p>
      {children}
    </Card>
  );
}

export function KpiStrip({
  item,
  fourth,
  showGain = true,
}: {
  item: HoldingRow;
  fourth: DetailKpi;
  showGain?: boolean;
}) {
  // "Other" holdings without an invested amount have no gain (the strip hides it).
  const gain = item.gain ?? 0;
  const gainPct = item.gain_pct ?? 0;
  const tone = gainTone(gain);
  const sign = gain > 0 ? "+" : "";
  const Icon = gain < 0 ? TrendingDown : TrendingUp;
  const xirr = xirrKpi(item, xirrStartDate(item));
  const tiles = (showGain ? 4 : 3) + (xirr ? 1 : 0);
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3",
        tiles === 5 ? "sm:grid-cols-5" : tiles === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3",
      )}
    >
      <Kpi label="Invested">
        <p className="num truncate text-base font-semibold whitespace-nowrap lg:text-lg">
          {formatINR(item.invested)}
        </p>
      </Kpi>
      <Kpi label="Current value">
        <p className="num truncate text-base font-semibold whitespace-nowrap lg:text-lg">
          {formatINR(item.current_value)}
        </p>
      </Kpi>
      {showGain ? (
      <Kpi label="Gain">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p
            className={cn(
              "num text-base font-semibold whitespace-nowrap lg:text-lg",
              tone,
            )}
          >
            {formatSignedINR(gain)}
          </p>
          <p className={cn("num flex items-center gap-1 text-xs", tone)}>
            {gain !== 0 ? <Icon className="size-3" aria-hidden /> : null}
            {sign}
            {formatPct(gainPct)}
          </p>
        </div>
      </Kpi>
      ) : null}
      {xirr ? (
        <Kpi label="XIRR">
          <p
            className={cn(
              "num text-base font-semibold whitespace-nowrap lg:text-lg",
              gainTone(xirr.value),
            )}
          >
            {xirr.value > 0 ? "+" : ""}
            {formatPct(xirr.value)}
          </p>
          {xirr.startDate ? (
            <p className="text-xs text-muted-foreground">
              per year since {formatDate(xirr.startDate)}
            </p>
          ) : null}
        </Kpi>
      ) : null}
      <Kpi label={fourth.label}>
        <p className="truncate text-base font-semibold whitespace-nowrap lg:text-lg">
          {fourth.value}
        </p>
        {fourth.sub ? (
          <p className="text-xs text-muted-foreground">{fourth.sub}</p>
        ) : null}
      </Kpi>
    </div>
  );
}
