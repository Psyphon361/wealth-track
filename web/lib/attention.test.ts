import { describe, expect, it } from "vitest";
import {
  actionCount,
  attentionToggleLabel,
  attentionTotal,
  cappedCountText,
  daysLeftText,
  dueText,
  holdingHref,
  lastUpdatedText,
  maturingAmountText,
  maturingLine,
  maturingStripText,
  maturingSumText,
  rateText,
  sipHref,
  sipsStripText,
  sipsSumText,
  staleStripText,
  visibleRows,
} from "./attention";
import type { AttentionMaturing, AttentionSip } from "./types";

function maturing(amount: number | null, approximate = false): AttentionMaturing {
  return { type: "fd", id: 1, name: "Deposit", date: "2027-01-02", days_left: 2, amount, approximate, rate: null };
}

function sip(amount: number, next_date = "2027-01-02"): AttentionSip {
  return { id: 1, fund_name: "Fund", mutual_fund_id: null, amount, next_date };
}

describe("attention helpers", () => {
  it("sums the true counts", () => {
    const a = {
      maturing: [],
      stale: [],
      sips: [],
      counts: { maturing: 25, stale: 2, sips: 1 },
    };
    expect(attentionTotal(a)).toBe(28);
  });

  it("slices rows to three unless expanded", () => {
    const rows = [1, 2, 3, 4, 5];
    expect(visibleRows(rows, false)).toEqual([1, 2, 3]);
    expect(visibleRows(rows, true)).toEqual(rows);
  });

  it("toggle label only when more than three", () => {
    expect(attentionToggleLabel(3, false)).toBeNull();
    expect(attentionToggleLabel(5, false)).toBe("Show All 5");
    expect(attentionToggleLabel(5, true)).toBe("Show Less");
  });

  it("days left text", () => {
    expect(daysLeftText(0)).toBe("Today");
    expect(daysLeftText(1)).toBe("Tomorrow");
    expect(daysLeftText(12)).toBe("In 12 days");
  });

  it("maturing line and amount", () => {
    expect(maturingLine("2027-01-07", 12)).toBe("Matures 7 Jan 2027 · In 12 days");
    expect(maturingAmountText(null, true)).toBe("—");
    expect(maturingAmountText(100000, false)).toContain("1,00,000");
    expect(maturingAmountText(100000, true).startsWith("~")).toBe(true);
  });

  it("rate, dates and links", () => {
    expect(rateText(7.25)).toBe("7.25% p.a.");
    expect(rateText(null)).toBeNull();
    expect(lastUpdatedText("2026-01-07")).toBe("Last updated 7 Jan 2026");
    expect(dueText("2026-11-12")).toBe("Due 12 Nov 2026");
    expect(holdingHref("fd", 4)).toBe("/portfolio/fd/4");
    expect(sipHref(9)).toBe("/portfolio/mf/9");
    expect(sipHref(null)).toBeNull();
  });
});

describe("attention summary helpers", () => {
  it("counts maturing holdings and stale balances only", () => {
    const a = {
      maturing: [],
      stale: [],
      sips: [],
      counts: { maturing: 25, stale: 2, sips: 1 },
    };
    expect(actionCount(a)).toBe(27);
    expect(actionCount({ ...a, counts: { maturing: 0, stale: 0, sips: 4 } })).toBe(0);
  });

  describe("maturingSumText", () => {
    it("omits sums without known amounts", () => {
      expect(maturingSumText([], 0)).toBeNull();
      expect(maturingSumText([], 3)).toBeNull();
      expect(maturingSumText([maturing(null), maturing(null, true)], 2)).toBeNull();
    });

    it("sums integer paise", () => {
      expect(maturingSumText([maturing(0.1), maturing(0.2)], 2)).toBe("₹0.30");
      expect(maturingSumText([maturing(0.004), maturing(0.004)], 2)).toBe("₹0.00");
    });

    it("marks approximate known amounts", () => {
      expect(maturingSumText([maturing(10), maturing(20, true)], 2)).toBe("~₹30.00");
    });

    it("reports unknown amounts without marking known exact amounts approximate", () => {
      expect(maturingSumText([maturing(10), maturing(null, true)], 2)).toBe("₹10.00 (+1 unknown)");
      expect(maturingSumText([maturing(10), maturing(null)], 2)).toBe("₹10.00 (+1 unknown)");
    });

    it("labels a capped sum", () => {
      expect(maturingSumText([maturing(10), maturing(20)], 25)).toBe("₹30.00 (first 2 of 25)");
    });

    it("combines approximation, unknown amounts and capping", () => {
      expect(maturingSumText([maturing(10, true), maturing(null)], 25)).toBe("~₹10.00 (1 unknown, first 2 of 25)");
    });
  });

  describe("sipsSumText", () => {
    it("omits empty sums", () => {
      expect(sipsSumText([], 0)).toBeNull();
      expect(sipsSumText([], 3)).toBeNull();
    });

    it("sums integer paise", () => {
      expect(sipsSumText([sip(0.1), sip(0.2)], 2)).toBe("₹0.30");
      expect(sipsSumText([sip(0.004), sip(0.004)], 2)).toBe("₹0.00");
    });

    it("labels a capped sum", () => {
      expect(sipsSumText([sip(1000), sip(2000)], 25)).toBe("₹3,000.00 (first 2 of 25)");
    });
  });

  describe("maturingStripText", () => {
    it("omits empty counts", () => {
      expect(maturingStripText([], 0)).toBeNull();
      expect(maturingStripText([maturing(10)], -1)).toBeNull();
    });

    it("shows the count when the sum is unavailable", () => {
      expect(maturingStripText([], 3)).toBe("3 maturing");
      expect(maturingStripText([maturing(null), maturing(null)], 2)).toBe("2 maturing");
    });

    it("shows the count and sum", () => {
      expect(maturingStripText([maturing(10), maturing(20)], 2)).toBe("2 maturing · ₹30.00");
      expect(maturingStripText([maturing(10, true), maturing(null)], 25)).toBe("25 maturing · ~₹10.00 (1 unknown, first 2 of 25)");
    });
  });

  it("formats stale balance counts", () => {
    expect(staleStripText(0)).toBeNull();
    expect(staleStripText(-1)).toBeNull();
    expect(staleStripText(1)).toBe("1 stale balance");
    expect(staleStripText(3)).toBe("3 stale balances");
  });

  describe("sipsStripText", () => {
    it("omits empty counts", () => {
      expect(sipsStripText([], 0)).toBeNull();
      expect(sipsStripText([sip(10)], -1)).toBeNull();
    });

    it("shows the count when no due date is available", () => {
      expect(sipsStripText([], 1)).toBe("1 SIP");
      expect(sipsStripText([], 4)).toBe("4 SIPs");
    });

    it("shows the due date for a single SIP", () => {
      expect(sipsStripText([sip(1000)], 1)).toBe("1 SIP due 2 Jan");
    });

    it("finds the earliest due date across unsorted rows", () => {
      const rows = [sip(1000, "2027-01-04"), sip(1000), sip(1000, "2027-01-03")];
      expect(sipsStripText(rows, 4)).toBe("4 SIPs · next 2 Jan");
    });
  });

  it("reports capped counts only when there are hidden rows", () => {
    expect(cappedCountText(20, 20)).toBeNull();
    expect(cappedCountText(20, 19)).toBeNull();
    expect(cappedCountText(20, 25)).toBe("Showing 20 of 25");
  });
});
