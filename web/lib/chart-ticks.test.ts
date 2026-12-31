import { describe, expect, it } from "vitest";
import { formatDateShortMonth, pickTicks, tickLabel } from "./chart-ticks";
import { isStale, STALE_MS } from "./networth-cache";

describe("labels", () => {
  it("uses Sep, not Sept", () => {
    expect(formatDateShortMonth("2026-09-23")).toBe("23 Sep 2026");
    expect(tickLabel("2026-09-05", "1y")).toBe("Sep 26");
    expect(tickLabel("2026-03-12", "1m")).toBe("12 Mar");
  });
});

describe("pickTicks", () => {
  const days = (start: string, n: number) => {
    const out: string[] = [];
    const d = new Date(start + "T00:00:00Z");
    for (let i = 0; i < n; i++) {
      out.push(d.toISOString().slice(0, 10));
      d.setUTCDate(d.getUTCDate() + 1);
    }
    return out;
  };
  it("skips 1M", () => {
    expect(pickTicks(days("2026-09-01", 30), "1m")).toBeUndefined();
  });
  it("has one tick per month, no duplicates, at most 8", () => {
    const ticks = pickTicks(days("2026-01-01", 200), "6m")!;
    expect(ticks.length).toBeLessThanOrEqual(8);
    const labels = ticks.map((t) => tickLabel(t, "6m"));
    expect(new Set(labels).size).toBe(labels.length);
  });
  it("widens for long All ranges", () => {
    const ticks = pickTicks(days("2020-01-01", 365 * 6), "all")!;
    expect(ticks.length).toBeLessThanOrEqual(8);
    const labels = ticks.map((t) => tickLabel(t, "all"));
    expect(new Set(labels).size).toBe(labels.length);
  });
  it("keeps monthly spacing across a 15-month All range", () => {
    const ticks = pickTicks(days("2025-10-01", 457), "all")!;
    expect(ticks).toEqual([
      "2025-10-01",
      "2025-12-01",
      "2026-02-01",
      "2026-04-01",
      "2026-06-01",
      "2026-08-01",
      "2026-10-01",
      "2026-12-01",
    ]);
  });
  it.each([
    ["1m", "2026-09-01", 30, "2026-09-01", "2026-09-30"],
    ["6m", "2026-01-01", 180, "2026-01-01", "2026-06-01"],
    ["1y", "2026-01-01", 365, "2026-01-01", "2026-12-01"],
    ["all", "2025-10-01", 457, "2025-10-01", "2026-12-01"],
    ["all", "2020-01-01", 365 * 6, "2020-01-01", "2025-01-01"],
  ] as const)("thins mobile %s ticks from %s", (range, start, n, first, last) => {
    const ticks = pickTicks(days(start, n), range, 4)!;
    expect(ticks).toHaveLength(4);
    expect(new Set(ticks).size).toBe(ticks.length);
    expect(ticks).toEqual([...ticks].sort());
    expect(ticks[0]).toBe(first);
    expect(ticks.at(-1)).toBe(last);
  });
  it("samples evenly and deduplicates daily ticks on mobile", () => {
    const dates = days("2026-09-01", 30);
    expect(pickTicks([dates[0], ...dates, dates[29]], "1m", 4)).toEqual([
      "2026-09-01", "2026-09-11", "2026-09-20", "2026-09-30",
    ]);
  });
});

describe("isStale", () => {
  it("is stale after 5 minutes", () => {
    expect(isStale(0, STALE_MS)).toBe(false);
    expect(isStale(0, STALE_MS + 1)).toBe(true);
  });
});
