"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, LayoutGrid, PieChart, Plus } from "lucide-react";
import { activeMobileTab } from "@/lib/mobile-nav";
import { cn } from "@/lib/utils";

const tabs = [
  { id: "dashboard", href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
  { id: "portfolio", href: "/portfolio", label: "Portfolio", icon: Briefcase },
  { id: "analytics", href: "/analytics", label: "Analytics", icon: PieChart },
] as const;

export function MobileBottomNav() {
  const activeTab = activeMobileTab(usePathname());

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border/80 bg-background/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto flex h-14 max-w-lg items-center gap-1 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]">
        {tabs.map(({ id, href, label, icon: Icon }) => {
          const active = activeTab === id;

          return (
            <Link
              key={id}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className={cn("size-5", active && "text-primary")} aria-hidden />
              <span>{label}</span>
            </Link>
          );
        })}
        <Link
          href="/add"
          aria-current={activeTab === "add" ? "page" : undefined}
          className={cn(
            "ml-1 inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-xs transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            activeTab === "add" && "ring-2 ring-primary/40 ring-offset-2 ring-offset-background",
          )}
        >
          <Plus className="size-4" aria-hidden />
          <span>Add</span>
        </Link>
      </div>
    </nav>
  );
}
