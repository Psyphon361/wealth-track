import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiGet } from "@/lib/api";
import * as holdingsCache from "@/lib/holdings-cache";
import {
  activeAssetFromPath,
  addLabel,
  isPortfolioGridPath,
  NAV_GROUPS,
  NAV_LABELS,
  NAV_ORDER,
  refreshPortfolioCounts,
  usePortfolioCounts,
  _resetPortfolioCountsForTest,
  type PortfolioCounts,
} from "./portfolio-nav";

vi.mock("@/lib/api", () => ({ apiGet: vi.fn() }));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useSyncExternalStore: vi.fn(),
}));

describe("portfolio navigation", () => {
  it("groups and orders assets as in the catalog", () => {
    expect(NAV_GROUPS).toEqual([
      { group: "Deposits", label: "Deposits", types: ["fd", "rd", "cash", "pf"] },
      { group: "Market-linked", label: "Market-Linked", types: ["stock", "mf", "nps", "bond", "gold"] },
      { group: "Other", label: "Other", types: ["other"] },
    ]);
    expect(NAV_ORDER).toEqual(["fd", "rd", "cash", "pf", "stock", "mf", "nps", "bond", "gold", "other"]);
  });

  it("uses the expected navigation and Add labels", () => {
    expect(NAV_LABELS).toEqual({
      fd: "FD", rd: "RD", cash: "Cash", pf: "EPF & PPF", stock: "Stocks",
      mf: "Mutual Funds", nps: "NPS", bond: "Bonds", gold: "Gold & Silver", other: "Other",
    });
    expect(NAV_ORDER.map(addLabel)).toEqual([
      "Add FD", "Add RD", "Add Cash", "Add EPF/PPF", "Add stocks",
      "Add mutual funds", "Add NPS", "Add bonds", "Add Gold & Silver", "Add other",
    ]);
  });

  it.each(NAV_ORDER)("recognises %s grid and detail paths", (type) => {
    expect(activeAssetFromPath(`/portfolio/${type}`)).toBe(type);
    expect(activeAssetFromPath(`/portfolio/${type}/`)).toBe(type);
    expect(activeAssetFromPath(`/portfolio/${type}/42`)).toBe(type);
    expect(isPortfolioGridPath(`/portfolio/${type}`)).toBe(true);
    expect(isPortfolioGridPath(`/portfolio/${type}/`)).toBe(true);
    expect(isPortfolioGridPath(`/portfolio/${type}/42`)).toBe(false);
  });

  it.each(["/portfolio", "/portfolio/", "/dashboard", "/portfolio/unknown", "/add/fd"])(
    "rejects %s as a portfolio asset path",
    (path) => {
      expect(activeAssetFromPath(path)).toBeNull();
      expect(isPortfolioGridPath(path)).toBe(false);
    },
  );
});

const get = vi.mocked(apiGet);

function dashboard(count: number, closedCount = 0) {
  return { by_type: [{ type: "fd", count, closed_count: closedCount }] };
}

function deferredResponse() {
  let resolve!: (response: ReturnType<typeof dashboard>) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<ReturnType<typeof dashboard>>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function settle(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

// Exercise the hook's actual subscription and snapshot callbacks in Vitest's
// Node environment without a DOM renderer.
function mountSubscriber() {
  let snapshot: PortfolioCounts | null;
  let unsubscribe!: () => void;
  const changes: (PortfolioCounts | null)[] = [];
  vi.mocked(useSyncExternalStore).mockImplementationOnce((subscribe, getSnapshot) => {
    unsubscribe = subscribe(() => {
      snapshot = getSnapshot() as PortfolioCounts | null;
      changes.push(snapshot);
    });
    return getSnapshot();
  });
  // eslint-disable-next-line react-hooks/rules-of-hooks -- React's hook is mocked above.
  snapshot = usePortfolioCounts();
  return { read: () => snapshot, changes, unmount: () => unsubscribe() };
}

describe("portfolio counts", () => {
  beforeEach(() => {
    _resetPortfolioCountsForTest();
    get.mockReset();
  });

  afterEach(() => {
    _resetPortfolioCountsForTest();
    vi.restoreAllMocks();
  });

  it("deduplicates simultaneous refreshes and cold subscribers", async () => {
    const request = deferredResponse();
    get.mockReturnValueOnce(request.promise);
    refreshPortfolioCounts();
    refreshPortfolioCounts();
    const first = mountSubscriber();
    const second = mountSubscriber();
    expect(get).toHaveBeenCalledExactlyOnceWith("/dashboard");
    expect(first.read()).toBeNull();
    expect(second.read()).toBeNull();

    request.resolve(dashboard(3, 2));
    await settle();
    expect(first.read()).toEqual({ fd: 5 });
    expect(second.read()).toBe(first.read());
  });

  it("gives warm subscribers the cached counts and subscribes to holdings once", async () => {
    const subscribeHoldings = vi.spyOn(holdingsCache, "subscribeHoldings");
    get.mockResolvedValueOnce(dashboard(3));
    const first = mountSubscriber();
    await settle();

    const second = mountSubscriber();
    expect(second.read()).toBe(first.read());
    expect(second.read()).toEqual({ fd: 3 });
    expect(get).toHaveBeenCalledTimes(1);
    expect(subscribeHoldings).toHaveBeenCalledTimes(1);

    first.unmount();
    second.unmount();
    holdingsCache.markHoldingsStale("fd");
    await settle();
    expect(get).toHaveBeenCalledTimes(1);

    get.mockResolvedValueOnce(dashboard(4));
    const third = mountSubscriber();
    expect(third.read()).toBeNull();
    await settle();
    expect(third.read()).toEqual({ fd: 4 });
    expect(get).toHaveBeenCalledTimes(2);
    expect(subscribeHoldings).toHaveBeenCalledTimes(2);
  });

  it("coalesces the two synchronous version bumps in a Paid From change", async () => {
    get.mockResolvedValueOnce(dashboard(1));
    const subscriber = mountSubscriber();
    await settle();

    const previousVersion = holdingsCache.anyHoldingsVersion();
    get.mockResolvedValueOnce(dashboard(2));
    holdingsCache.markHoldingsChanged("fd", true);
    expect(holdingsCache.anyHoldingsVersion()).toBe(previousVersion + 2);
    expect(get).toHaveBeenCalledTimes(1);
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    expect(subscriber.read()).toEqual({ fd: 2 });
  });

  it("discards a stale in-flight response and fetches again once", async () => {
    const first = deferredResponse();
    const second = deferredResponse();
    get.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const subscriber = mountSubscriber();
    holdingsCache.markHoldingsChanged("fd", true);
    await settle();
    expect(get).toHaveBeenCalledTimes(1);

    first.resolve(dashboard(99));
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    expect(subscriber.read()).toBeNull();
    expect(subscriber.changes.every((value) => value === null)).toBe(true);

    second.resolve(dashboard(4, 1));
    await settle();
    expect(subscriber.read()).toEqual({ fd: 5 });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("clears a rejected request without retrying until explicitly refreshed", async () => {
    const request = deferredResponse();
    get.mockReturnValueOnce(request.promise);
    const subscriber = mountSubscriber();
    request.reject(new Error("Network error"));
    await settle();
    expect(get).toHaveBeenCalledTimes(1);
    expect(subscriber.read()).toBeNull();

    get.mockResolvedValueOnce(dashboard(7));
    refreshPortfolioCounts();
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    expect(subscriber.read()).toEqual({ fd: 7 });
  });

  it("does not follow up a stale response after all subscribers unmount", async () => {
    const request = deferredResponse();
    get.mockReturnValueOnce(request.promise);
    const subscriber = mountSubscriber();
    holdingsCache.markHoldingsStale("fd");
    subscriber.unmount();

    request.resolve(dashboard(99));
    await settle();
    expect(get).toHaveBeenCalledTimes(1);

    get.mockResolvedValueOnce(dashboard(2));
    const next = mountSubscriber();
    expect(next.read()).toBeNull();
    await settle();
    expect(next.read()).toEqual({ fd: 2 });
  });

  it("isolates requests and queued invalidations across test resets", async () => {
    const oldRequest = deferredResponse();
    const newRequest = deferredResponse();
    get.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(newRequest.promise);
    mountSubscriber();
    holdingsCache.markHoldingsStale("fd");
    _resetPortfolioCountsForTest();

    const subscriber = mountSubscriber();
    oldRequest.resolve(dashboard(99));
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    expect(subscriber.read()).toBeNull();
    expect(subscriber.changes).toEqual([]);

    newRequest.resolve(dashboard(2));
    await settle();
    expect(subscriber.read()).toEqual({ fd: 2 });
  });
});
