"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AddMenu } from "@/components/add-menu";
import { AssetSwitcher } from "@/components/portfolio/asset-switcher";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { useBreadcrumbLabelValue } from "@/components/breadcrumb-label";
import { GlobalSearch } from "@/components/search/global-search";
import { PrivacyToggle } from "@/components/privacy-toggle";
import { Skeleton } from "@/components/ui/skeleton";
import { UserMenu } from "@/components/user-menu";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { useIsMobile } from "@/hooks/use-mobile";
import { ASSET_SLUGS, getAssetEntry } from "@/lib/asset-catalog";
import { activeAssetFromPath, isPortfolioGridPath } from "@/lib/portfolio-nav";
import { ASSET_TYPE_LABELS, type AssetType } from "@/lib/types";

type Crumb = { label: string; href?: string; pending?: boolean };

function getCrumbs(pathname: string, detailLabel: string | null): Crumb[] {
  if (pathname === "/dashboard") return [{ label: "Dashboard" }];
  if (pathname === "/analytics") return [{ label: "Analytics" }];
  if (pathname === "/analytics/performance") return [{ label: "Analytics", href: "/analytics" }, { label: "Performance" }];
  if (pathname === "/analytics/interest") return [{ label: "Analytics", href: "/analytics" }, { label: "Interest & TDS" }];
  if (pathname === "/analytics/gains") return [{ label: "Analytics", href: "/analytics" }, { label: "Capital Gains" }];
  if (pathname === "/portfolio") return [{ label: "Portfolio" }];
  if (pathname.startsWith("/portfolio/")) {
    const [slug, id] = pathname.slice("/portfolio/".length).split("/");
    if (id && ASSET_SLUGS.includes(slug as AssetType)) {
      return [
        { label: "Portfolio", href: "/portfolio" },
        { label: ASSET_TYPE_LABELS[slug as AssetType], href: `/portfolio/${slug}` },
        { label: detailLabel ?? "", pending: detailLabel === null },
      ];
    }
    return ASSET_SLUGS.includes(slug as AssetType)
      ? [
          { label: "Portfolio", href: "/portfolio" },
          { label: ASSET_TYPE_LABELS[slug as AssetType] },
        ]
      : [{ label: "Portfolio", href: "/portfolio" }];
  }
  if (pathname === "/deleted") return [{ label: "Recently deleted" }];
  if (pathname === "/add") return [{ label: "Add asset" }];
  if (pathname.startsWith("/add/")) {
    const slug = pathname.slice("/add/".length).split("/")[0];
    const entry = getAssetEntry(slug);
    return entry
      ? [{ label: "Add asset", href: "/add" }, { label: entry.title }]
      : [{ label: "Add asset", href: "/add" }];
  }
  return [{ label: "Wealth Tracker" }];
}

export function SiteHeader() {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const { state } = useSidebar();
  const showSwitcher = (isMobile || state === "collapsed") && isPortfolioGridPath(pathname);
  const activeAsset = activeAssetFromPath(pathname);
  const detailLabel = useBreadcrumbLabelValue();
  const crumbs = getCrumbs(pathname, detailLabel);
  const holdingDetailHref = pathname.startsWith("/portfolio/") && crumbs.length === 3 ? crumbs[1].href : undefined;
  return (
    <div className="@container sticky top-0 z-10 shrink-0 bg-background/80 backdrop-blur pt-[env(safe-area-inset-top)] md:rounded-t-xl">
      <header className="flex h-12 items-center gap-1 border-b pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:gap-2 sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] @4xl:grid @4xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @4xl:items-center @4xl:gap-3">
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <SidebarTrigger className="-ml-1 size-9 shrink-0 md:hidden" />
          <Separator orientation="vertical" className="shrink-0 data-vertical:h-4 data-vertical:self-center md:hidden" />
          {holdingDetailHref ? (
            <Link href={holdingDetailHref} className="inline-flex min-w-0 items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground md:hidden">
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{crumbs[1].label}</span>
            </Link>
          ) : null}
          <Breadcrumb className={holdingDetailHref ? "min-w-0 hidden md:block" : "min-w-0"}>
            <BreadcrumbList className="flex-nowrap gap-1 sm:gap-1.5">
              {crumbs.map((crumb, i) => {
                const last = i === crumbs.length - 1;
                return (
                  <Fragment key={crumb.label}>
                    {i > 0 ? <BreadcrumbSeparator className="hidden @2xl:inline-flex [&>svg]:size-3" /> : null}
                    <BreadcrumbItem className={last ? "min-w-0 [&>button]:min-w-0 [&>button]:shrink" : "hidden @2xl:flex min-w-0 shrink-[3] whitespace-nowrap @4xl:shrink-0"}>
                      {last || !crumb.href ? (
                        crumb.pending ? (
                          <Skeleton className="h-4 w-24" />
                        ) : last && showSwitcher && activeAsset ? (
                          <AssetSwitcher active={activeAsset} />
                        ) : (
                          <BreadcrumbPage
                            className="block min-w-0 max-w-[40vw] truncate"
                            title={crumb.label}
                          >
                            {crumb.label}
                          </BreadcrumbPage>
                        )
                      ) : (
                        <BreadcrumbLink href={crumb.href}>
                          {crumb.label}
                        </BreadcrumbLink>
                      )}
                    </BreadcrumbItem>
                  </Fragment>
                );
              })}
            </BreadcrumbList>
          </Breadcrumb>
        </div>
        <div className="ml-auto shrink-0 @4xl:ml-0 @4xl:justify-self-center">
          <GlobalSearch />
        </div>
        <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2 md:max-w-[calc(100%_-_clamp(10rem,30cqw,24rem)_-_4rem)] @4xl:max-w-full @4xl:justify-self-end">
          <PrivacyToggle />
          <AddMenu />
          <UserMenu />
        </div>
      </header>
    </div>
  );
}
