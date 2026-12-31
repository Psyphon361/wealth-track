import { afterEach, describe, expect, it } from "vitest";
import { chartDomain, formatYAxisTick, niceYAxis, rangeGrowth } from "./networth-range";
import { _resetPrivacyForTest, MASKED_INR_COMPACT, setPrivacyHidden } from "./privacy";

afterEach(_resetPrivacyForTest);

describe("rangeGrowth", () => {
  it("is null with fewer than 2 points", () => {
    expect(rangeGrowth([])).toBeNull();
    expect(rangeGrowth([{ invested: 1, current: 2 }])).toBeNull();
  });

  it("is the change in gain between first and last", () => {
    expect(
      rangeGrowth([
        { invested: 100, current: 110 },
        { invested: 120, current: 150 },
      ]),
    ).toBe(20);
  });

  it("can be negative", () => {
    expect(
      rangeGrowth([
        { invested: 100, current: 120 },
        { invested: 100, current: 90 },
      ]),
    ).toBe(-30);
  });
});

describe("chartDomain", () => {
  it("pads the span by 8%", () => {
    const [lo, hi] = chartDomain([
      { invested: 1000, current: 1100 },
      { invested: 1000, current: 1200 },
    ]);
    expect(lo).toBeCloseTo(984);
    expect(hi).toBeCloseTo(1216);
  });

  it("uses 2% of the value when the span is 0", () => {
    const [lo, hi] = chartDomain([{ invested: 1000, current: 1000 }]);
    expect(lo).toBeCloseTo(980);
    expect(hi).toBeCloseTo(1020);
  });

  it("floors the lower bound at 0", () => {
    const [lo] = chartDomain([
      { invested: 0, current: 10 },
      { invested: 0, current: 1000 },
    ]);
    expect(lo).toBe(0);
  });
});

describe("formatYAxisTick", () => {
  it("distinguishes nearby crore ticks", () => {
    const ticks = [12_000_000, 12_050_000, 12_100_000];
    expect(ticks.map((tick) => formatYAxisTick(tick, ticks))).toEqual([
      "₹1.200Cr", "₹1.205Cr", "₹1.210Cr",
    ]);
  });

  it("distinguishes the ticks for a flat zero series", () => {
    const { ticks } = niceYAxis([{ invested: 0, current: 0 }]);
    expect(ticks.map((tick) => formatYAxisTick(tick, ticks))).toEqual([
      "₹0", "₹0.25", "₹0.50", "₹0.75", "₹1",
    ]);
    expect([0, 1].map((tick) => formatYAxisTick(tick, [0, 1]))).toEqual(["₹0", "₹1"]);
  });

  it("keeps fractional ticks accurate across zero", () => {
    const ticks = [-0.05, -0.025, 0, 0.025, 0.05];
    expect(ticks.map((tick) => formatYAxisTick(tick, ticks))).toEqual([
      "-₹0.050", "-₹0.025", "₹0", "₹0.025", "₹0.050",
    ]);
  });

  it("keeps ordinary lakh ticks compact", () => {
    const ticks = [0, 400_000, 800_000, 1_200_000, 1_600_000];
    expect(ticks.map((tick) => formatYAxisTick(tick, ticks))).toEqual([
      "₹0", "₹4L", "₹8L", "₹12L", "₹16L",
    ]);
  });

  it("masks every tick in privacy mode", () => {
    const ticks = [0, 0.25, 0.5, 0.75, 1];
    setPrivacyHidden(true);
    expect(ticks.map((tick) => formatYAxisTick(tick, ticks))).toEqual(
      ticks.map(() => MASKED_INR_COMPACT),
    );
    setPrivacyHidden(false);
    expect(formatYAxisTick(0.25, ticks)).toBe("₹0.25");
  });
});

describe("niceYAxis", () => {
  it.each([
    { points: [] },
    { points: [{ invested: NaN, current: 100 }] },
    { points: [{ invested: 100, current: Infinity }] },
    { points: [{ invested: -Infinity, current: 100 }] },
  ])("returns the fallback for empty or non-finite points ($points)", ({ points }) => {
    expect(niceYAxis(points)).toEqual({ domain: [0, 0], ticks: [0] });
  });

  it("pads a flat zero series", () => {
    expect(niceYAxis([{ invested: 0, current: 0 }])).toEqual({
      domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1],
    });
  });

  it("normalizes fractional ticks", () => {
    expect(niceYAxis([{ invested: 0.1, current: 0.3 }])).toEqual({
      domain: [0, 0.4], ticks: [0, 0.1, 0.2, 0.3, 0.4],
    });
  });

  it.each([
    [1000, 1000],
    [-1000, -1000],
    [-1000, -200],
    [-1000, 200],
    [0.000001, 0.000005],
    [0, 1_250_000],
    [12_000_000, 24_000_000],
    [1e200, 2e200],
  ])("covers %s to %s with uniformly spaced clean ticks", (min, max) => {
    const { domain, ticks } = niceYAxis([{ invested: min, current: max }]);
    expect(domain[0]).toBeLessThanOrEqual(min);
    expect(domain[1]).toBeGreaterThanOrEqual(max);
    expect(ticks[0]).toBe(domain[0]);
    expect(ticks.at(-1)).toBe(domain[1]);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.length).toBeLessThanOrEqual(5);
    const step = ticks[1] - ticks[0];
    const magnitude = 10 ** Math.floor(Math.log10(step));
    expect([1, 2, 2.5, 5].some((factor) =>
      Math.abs(step / magnitude - factor) < 1e-8 ||
      Math.abs(step / magnitude - 10 * factor) < 1e-8,
    )).toBe(true);
    for (let i = 1; i < ticks.length; i++) {
      expect((ticks[i] - ticks[i - 1]) / step).toBeCloseTo(1, 10);
    }
  });

  it("keeps a nonzero lower bound when values are far from zero", () => {
    const { domain, ticks } = niceYAxis([{ invested: 12_000_000, current: 24_000_000 }]);
    expect(domain).toEqual([10_000_000, 25_000_000]);
    expect(ticks).toEqual([10_000_000, 15_000_000, 20_000_000, 25_000_000]);
  });

  it("honours a different tick limit", () => {
    const { ticks } = niceYAxis([{ invested: 0, current: 100 }], 2);
    expect(ticks.length).toBeGreaterThanOrEqual(2);
    expect(ticks.length).toBeLessThanOrEqual(3);
  });

  it("keeps finite data visible when a clean step is impossible", () => {
    const { domain, ticks } = niceYAxis([{ invested: -10, current: 10 }], 1);
    expect(domain).toEqual([-10, 10]);
    expect(ticks).toEqual(domain);
    const extreme = niceYAxis([{ invested: -Number.MAX_VALUE, current: Number.MAX_VALUE }]);
    expect(extreme.domain).toEqual([-Number.MAX_VALUE, Number.MAX_VALUE]);
    expect(extreme.ticks).toEqual(extreme.domain);
  });
});
