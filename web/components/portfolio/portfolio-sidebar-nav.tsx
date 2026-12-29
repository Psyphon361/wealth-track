"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, ChevronDown, ChevronRight, type LucideIcon } from "lucide-react";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { ASSET_CATALOG } from "@/lib/asset-catalog";
import { NAV_GROUPS, NAV_LABELS, activeAssetFromPath, usePortfolioCounts } from "@/lib/portfolio-nav";
import type { AssetType } from "@/lib/types";
import { cn } from "@/lib/utils";

const ASSET_ICONS = Object.fromEntries(
  ASSET_CATALOG.map((asset) => [asset.type, asset.icon]),
) as Record<AssetType, LucideIcon>;

export function PortfolioSidebarNav() {
  const pathname = usePathname();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const counts = usePortfolioCounts();
  const iconOnly = state === "collapsed" && !isMobile;
  const inPortfolio = pathname === "/portfolio" || pathname.startsWith("/portfolio/");
  const activeAsset = activeAssetFromPath(pathname);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (inPortfolio) {
      // Reopen on entry to Portfolio while allowing the user to collapse it within the section.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExpanded(true);
    }
  }, [inPortfolio]);

  const Chevron = expanded ? ChevronDown : ChevronRight;

  return (
    <SidebarMenuItem>
      {iconOnly ? (
        <SidebarMenuButton
          isActive={inPortfolio}
          tooltip="Portfolio"
          className="text-[13.5px]"
          render={<Link href="/portfolio" />}
        >
          <Briefcase />
          <span>Portfolio</span>
        </SidebarMenuButton>
      ) : (
        <SidebarMenuButton
          isActive={inPortfolio && !expanded}
          tooltip="Portfolio"
          className="text-[13.5px]"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          <Briefcase />
          <span className="flex-1 truncate">Portfolio</span>
          <Chevron className="size-3.5 text-muted-foreground transition-transform" />
        </SidebarMenuButton>
      )}
      {!iconOnly && expanded ? (
        <SidebarMenuSub className="mr-0 pr-0 gap-2 py-1">
          {NAV_GROUPS.map((group) => (
            <li key={group.group}>
              <div className="px-2 pt-1 pb-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
                {group.label}
              </div>
              <ul>
                {group.types.map((type) => {
                  const isActive = type === activeAsset;
                  const Icon = ASSET_ICONS[type];
                  const count = counts?.[type];
                  const isZero = count === 0;
                  return (
                    <SidebarMenuSubItem key={type}>
                      <SidebarMenuSubButton
                        isActive={isActive}
                        render={
                          <Link
                            href={`/portfolio/${type}`}
                            onClick={() => { if (isMobile) setOpenMobile(false); }}
                          />
                        }
                        className={cn(
                          "h-7 gap-2 px-2 data-[size=md]:text-[13px] [&>svg]:size-3.5 [&>svg]:text-current [&>span:last-child]:overflow-visible [&>span:last-child]:text-clip",
                          isActive ? "font-medium text-sidebar-foreground" : isZero ? "text-muted-foreground/55 hover:text-sidebar-foreground" : "text-muted-foreground hover:text-sidebar-foreground",
                          isActive && "[&>svg]:text-primary",
                        )}
                      >
                        <Icon className={cn("size-3.5 shrink-0", isActive && "text-primary")} />
                        <span className="min-w-0 flex-1 truncate">{NAV_LABELS[type]}</span>
                        {count !== undefined ? (
                          <span className={cn(
                            "num shrink-0 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[11px] leading-none font-medium",
                            isActive ? "bg-primary/15 text-primary" : isZero ? "text-muted-foreground/50" : "bg-sidebar-accent/70 text-muted-foreground",
                          )}>
                            {count}
                          </span>
                        ) : (
                          <span aria-hidden className="shrink-0 inline-flex h-[18px] min-w-[18px] rounded-full bg-primary/10 animate-pulse motion-reduce:animate-none" />
                        )}
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  );
                })}
              </ul>
            </li>
          ))}
        </SidebarMenuSub>
      ) : null}
    </SidebarMenuItem>
  );
}
