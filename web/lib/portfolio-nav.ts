import { useSyncExternalStore } from "react";
import { apiGet } from "@/lib/api";
import { ASSET_CATALOG, ASSET_GROUPS } from "@/lib/asset-catalog";
import { anyHoldingsVersion, subscribeHoldings } from "@/lib/holdings-cache";
import type { AssetType, DashboardResponse } from "@/lib/types";

export const NAV_GROUPS: { group: string; label: string; types: AssetType[] }[] =
  ASSET_GROUPS.map((group) => ({
    group,
    label: group === "Market-linked" ? "Market-Linked" : group,
    types: ASSET_CATALOG.filter((asset) => asset.group === group).map((asset) => asset.type),
  }));

export const NAV_ORDER: AssetType[] = NAV_GROUPS.flatMap((group) => group.types);

export const NAV_LABELS: Record<AssetType, string> = {
  fd: "FD",
  rd: "RD",
  stock: "Stocks",
  bond: "Bonds",
  mf: "Mutual Funds",
  gold: "Gold & Silver",
  cash: "Cash",
  pf: "EPF & PPF",
  nps: "NPS",
  other: "Other",
};

export function addLabel(type: AssetType): string {
  const label = NAV_LABELS[type];
  if (type === "pf") return "Add EPF/PPF";
  const keepCase =
    type === "fd" ||
    type === "rd" ||
    type === "gold" ||
    type === "cash" ||
    type === "nps";
  return `Add ${keepCase ? label : label.toLowerCase()}`;
}

export function activeAssetFromPath(pathname: string): AssetType | null {
  const [root, section, slug] = pathname.split("/");
  if (root !== "" || section !== "portfolio") return null;
  return NAV_ORDER.find((type) => type === slug) ?? null;
}

export function isPortfolioGridPath(pathname: string): boolean {
  const type = activeAssetFromPath(pathname);
  return type !== null &&
    (pathname === `/portfolio/${type}` || pathname === `/portfolio/${type}/`);
}

export type PortfolioCounts = Partial<Record<AssetType, number>>;

let cachedCounts: PortfolioCounts | null = null;
let cachedVersion = -1;
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();
let unsubscribeHoldings: (() => void) | null = null;
let invalidationQueued = false;
let resetGeneration = 0;

function getSnapshot(): PortfolioCounts | null {
  return cachedVersion === anyHoldingsVersion() ? cachedCounts : null;
}

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

/** Refresh the shared counts, reusing any request already in progress. */
export function refreshPortfolioCounts(): void {
  if (inFlight !== null) return;

  const reqVersion = anyHoldingsVersion();
  const p = apiGet<DashboardResponse>("/dashboard")
    .then((response) => {
      if (inFlight !== p) return;
      // Release the request before a stale response triggers a follow-up.
      inFlight = null;
      if (anyHoldingsVersion() !== reqVersion) {
        if (listeners.size > 0) refreshPortfolioCounts();
        return;
      }

      const next: PortfolioCounts = {};
      for (const row of response.by_type) next[row.type] = row.count + row.closed_count;
      cachedCounts = next;
      cachedVersion = reqVersion;
      notifyListeners();
    })
    .catch(() => {
      if (inFlight === p) inFlight = null;
      // Counts are decorative; the grid reports its own errors.
    });
  inFlight = p;
}

function queueInvalidation(): void {
  if (invalidationQueued) return;
  invalidationQueued = true;
  const generation = resetGeneration;
  queueMicrotask(() => {
    if (generation !== resetGeneration) return;
    invalidationQueued = false;
    if (listeners.size === 0 || getSnapshot() !== null) return;
    notifyListeners();
    refreshPortfolioCounts();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) unsubscribeHoldings = subscribeHoldings(queueInvalidation);
  if (getSnapshot() === null) refreshPortfolioCounts();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      unsubscribeHoldings?.();
      unsubscribeHoldings = null;
    }
  };
}

export function usePortfolioCounts(): PortfolioCounts | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function _resetPortfolioCountsForTest(): void {
  unsubscribeHoldings?.();
  unsubscribeHoldings = null;
  listeners.clear();
  cachedCounts = null;
  cachedVersion = -1;
  inFlight = null;
  invalidationQueued = false;
  resetGeneration += 1;
}
