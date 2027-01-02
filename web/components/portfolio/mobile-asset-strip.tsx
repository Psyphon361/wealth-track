"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ASSET_CATALOG } from "@/lib/asset-catalog";
import { NAV_LABELS, NAV_ORDER, usePortfolioCounts } from "@/lib/portfolio-nav";
import type { AssetType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ASSET_ICONS = Object.fromEntries(
  ASSET_CATALOG.map((asset) => [asset.type, asset.icon]),
) as Record<AssetType, LucideIcon>;

export function MobileAssetStrip({ active }: { active: AssetType }) {
  const counts = usePortfolioCounts();
  const listRef = useRef<HTMLUListElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  const order = counts === null ? NAV_ORDER : [
    ...NAV_ORDER.filter((type) => (counts[type] ?? 0) > 0),
    ...NAV_ORDER.filter((type) => (counts[type] ?? 0) === 0),
  ];

  useLayoutEffect(() => {
    const list = listRef.current;
    const item = activeRef.current;
    if (!list || !item) return;
    list.scrollTo({
      left: item.offsetLeft + (item.offsetWidth - list.clientWidth) / 2,
      behavior: "instant",
    });
  }, [active, counts]);

  return (
    <nav aria-label="Portfolio asset types" className="min-w-0 md:hidden">
      <ul ref={listRef} className="no-scrollbar relative flex items-center gap-1.5 overflow-x-auto p-1">
        {order.map((type) => {
          const isActive = type === active;
          const count = counts === null ? null : counts[type] ?? 0;
          const Icon = ASSET_ICONS[type];
          return (
            <li key={type} ref={isActive ? activeRef : null} className="shrink-0">
              <Link
                href={`/portfolio/${type}`}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "border-primary/40 bg-primary/15 text-foreground font-medium"
                    : count === 0
                      ? "border-border/50 text-muted-foreground/70 hover:text-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon aria-hidden className={cn("size-3.5", isActive && "text-primary")} />
                {NAV_LABELS[type]}
                <span
                  aria-hidden={count === null || undefined}
                  className={cn(
                    "num inline-flex h-[18px] min-w-[24px] items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-medium",
                    count === null ? "animate-pulse bg-muted" : isActive ? "bg-primary/15 text-primary" : "bg-muted",
                  )}
                >
                  {count}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
