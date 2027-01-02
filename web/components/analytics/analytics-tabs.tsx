"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/analytics", label: "Overview", shortLabel: "Overview" },
  { href: "/analytics/performance", label: "Performance", shortLabel: "Returns" },
  { href: "/analytics/interest", label: "Interest & TDS", shortLabel: "Interest" },
  { href: "/analytics/gains", label: "Capital Gains", shortLabel: "Gains" },
];

/** Pill bar linking the analytics sub-pages. */
export function AnalyticsTabs() {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const ul = listRef.current;
    const activeEl = activeRef.current;
    if (!ul || !activeEl) return;

    const activeLeft = activeEl.offsetLeft;
    const activeRight = activeLeft + activeEl.offsetWidth;
    const fadeWidth = 12; // Match the w-3 gradient overlays.
    let targetLeft = ul.scrollLeft;
    if (activeLeft < ul.scrollLeft + fadeWidth) {
      targetLeft = activeLeft - fadeWidth;
    } else if (activeRight > ul.scrollLeft + ul.clientWidth - fadeWidth) {
      targetLeft = activeRight - ul.clientWidth + fadeWidth;
    }

    ul.scrollTo({ left: targetLeft, behavior: "instant" });
  }, [pathname]);

  useEffect(() => {
    const ul = listRef.current;
    if (!ul) return;

    const updateScrollState = () => {
      setCanScrollLeft(ul.scrollLeft > 1);
      setCanScrollRight(ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 1);
    };

    ul.addEventListener("scroll", updateScrollState, { passive: true });
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(ul);
    for (const tab of ul.children) ro.observe(tab);

    return () => {
      ul.removeEventListener("scroll", updateScrollState);
      ro.disconnect();
    };
  }, []);

  const pill =
    "flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[13px] whitespace-nowrap outline-none transition-colors focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:px-3 sm:text-[13.5px]";

  return (
    <nav aria-label="Analytics sections" className="relative min-w-0">
      <ul
        ref={listRef}
        className="no-scrollbar relative flex items-center gap-1 overflow-x-auto p-1"
      >
        {TABS.map((tab) => {
          const isActive =
            tab.href === "/analytics"
              ? pathname === "/analytics"
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href} className="shrink-0">
              <Link
                ref={isActive ? activeRef : undefined}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  pill,
                  isActive
                    ? "border-border bg-muted font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                )}
              >
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {canScrollLeft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-background/95 to-transparent"
        />
      )}
      {canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-3 bg-gradient-to-l from-background/95 to-transparent"
        />
      )}
    </nav>
  );
}
