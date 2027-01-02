"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { ASSET_CATALOG } from "@/lib/asset-catalog";
import { NAV_GROUPS, NAV_LABELS, usePortfolioCounts } from "@/lib/portfolio-nav";
import type { AssetType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ASSET_ICONS = Object.fromEntries(
  ASSET_CATALOG.map((asset) => [asset.type, asset.icon]),
) as Record<AssetType, LucideIcon>;

const SHORT_LABELS: Record<AssetType, string> = {
  ...NAV_LABELS,
  pf: "PF",
  mf: "MF",
  gold: "Gold",
};

export function AssetSwitcher({ active }: { active: AssetType }) {
  const [open, setOpen] = useState(false);
  const counts = usePortfolioCounts();
  const ActiveIcon = ASSET_ICONS[active];
  const activeCount = counts?.[active];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="h-9 min-w-0 max-w-full gap-1.5 px-2 text-[13px] font-medium md:h-7"
            aria-label="Switch asset type"
          />
        }
      >
        <ActiveIcon className="size-3.5 text-primary" />
        <span className="min-w-0 truncate sm:hidden">{SHORT_LABELS[active]}</span>
        <span className="hidden max-w-[36vw] truncate sm:inline">{NAV_LABELS[active]}</span>
        {activeCount !== undefined ? (
          <span className="num inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary/15 px-1.5 text-[11px] leading-none font-medium text-primary">
            {activeCount}
          </span>
        ) : null}
        <ChevronDown className="size-3.5 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="w-60 p-1.5" aria-label="Asset types">
        {NAV_GROUPS.map((group) => (
          <div key={group.group}>
            <div className="px-2 pt-1 pb-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
              {group.label}
            </div>
            {group.types.map((type) => {
              const isActive = type === active;
              const count = counts?.[type];
              const Icon = ASSET_ICONS[type];
              return (
                <Link
                  key={type}
                  href={`/portfolio/${type}`}
                  onClick={() => setOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors",
                    isActive ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <Icon className={cn("size-3.5 shrink-0", isActive && "text-primary")} />
                  <span className="min-w-0 flex-1 truncate">{NAV_LABELS[type]}</span>
                  {count !== undefined ? (
                    <span className={cn(
                      "num shrink-0 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-medium",
                      isActive ? "bg-primary/15 text-primary" : count === 0 ? "text-muted-foreground/50" : "bg-accent text-muted-foreground",
                    )}>
                      {count}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
