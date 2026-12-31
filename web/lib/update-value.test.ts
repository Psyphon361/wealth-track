import { describe, expect, it } from "vitest";
import {
  cashUpdateSchema,
  moneyUpdateSchema,
  npsUpdateSchema,
  CASH_BALANCE_NEGATIVE_ERROR,
  MAX_MONEY_ERROR,
  PF_BACKDATE_RECURRING_ERROR,
  PF_CONTRIBUTED_MAX_ERROR,
} from "../components/forms/schema";
import {
  amountBody,
  amountDefaults,
  amountLabel,
  canUpdateValue,
  countPfContributionDates,
  currentFigureText,
  npsBody,
  npsDefaults,
  pfRecurringNote,
  updateValueLabel,
  validatePfUpdateDate,
} from "./update-value";

const open = { status: "active" as const, settled: false, closed_on: null, exit: null };
const sold = { ...open, status: "sold" as const, closed_on: "2026-01-15" };

describe("update value helpers", () => {
  it("labels the action per type", () => {
    expect(updateValueLabel("cash")).toBe("Update Balance");
    expect(updateValueLabel("pf")).toBe("Update Balance");
    expect(updateValueLabel("other")).toBe("Update Value");
    expect(updateValueLabel("nps")).toBe("Update Units");
    expect(updateValueLabel("stock")).toBeNull();
  });

  it("hides the action for other types and closed holdings", () => {
    expect(canUpdateValue("cash", open)).toBe(true);
    expect(canUpdateValue("other", sold)).toBe(false);
    expect(canUpdateValue("fd", open)).toBe(false);
  });

  it("pre-fills current values and today's date", () => {
    expect(amountDefaults("cash", { balance: 1500.5 }, "2026-11-10")).toEqual({
      amount: "1500.5",
      date: "2026-11-10",
    });
    expect(amountDefaults("other", { current_value: 900 }, "2026-11-10").amount).toBe("900");
    expect(npsDefaults({ units: 12.3456, contributed: 5000 })).toEqual({
      units: "12.3456",
      contributed: "5000",
    });
  });

  it("builds the request bodies", () => {
    expect(amountBody("cash", 10, "2026-11-10")).toEqual({
      balance: 10,
      balance_date: "2026-11-10",
    });
    expect(amountBody("pf", 10, "2026-11-10")).toEqual({
      balance: 10,
      balance_date: "2026-11-10",
    });
    expect(amountBody("other", 10, "2026-11-10")).toEqual({
      current_value: 10,
      value_date: "2026-11-10",
    });
    expect(npsBody(1.5, 200)).toEqual({ units: 1.5, contributed: 200 });
    expect(amountLabel("other")).toBe("Current Value");
    expect(amountLabel("cash")).toBe("Balance");
  });

  it("describes the current figure", () => {
    expect(currentFigureText("cash", { balance: 1000, balance_date: "2026-01-05" })).toContain(
      "as of",
    );
    expect(currentFigureText("nps", { units: 2, contributed: 1000 })).toContain("2.0000 units");
  });
});

describe("PF recurring balance updates", () => {
  const row = { kind: "epf", balance_date: "2026-06-15", contributed: 100_000, monthly_contribution: 25_000 };

  it.each([
    ["2026-06-15", "2026-06-30", 0],
    ["2026-06-15", "2026-07-01", 1],
    ["2026-07-01", "2026-07-01", 0],
    ["2026-07-01", "2026-08-01", 1],
    ["2025-11-10", "2026-02-01", 3],
    ["2024-02-29", "2024-03-01", 1],
    ["2026-08-01", "2026-07-01", 0],
  ])("counts contributions from %s through %s", (oldDate, newDate, expected) => {
    expect(countPfContributionDates(oldDate, newDate)).toBe(expected);
  });

  it("accepts same-month and same-day date updates", () => {
    expect(validatePfUpdateDate(row, "2026-06-01")).toBeNull();
    expect(validatePfUpdateDate(row, "2026-06-15")).toBeNull();
    expect(validatePfUpdateDate(row, "2026-06-30")).toBeNull();
  });

  it("refuses backdating across a contribution date, including an anchor on the 1st", () => {
    expect(validatePfUpdateDate(row, "2026-05-31")).toBe(PF_BACKDATE_RECURRING_ERROR);
    expect(validatePfUpdateDate({ ...row, kind: "vpf", balance_date: "2026-07-01" }, "2026-06-30")).toBe(PF_BACKDATE_RECURRING_ERROR);
  });

  it("permits exactly ₹100 crore and refuses one paisa more", () => {
    const nearCap = { ...row, contributed: 999_974_999.99, monthly_contribution: 25_000.01 };
    expect(validatePfUpdateDate(nearCap, "2026-07-01")).toBeNull();
    expect(validatePfUpdateDate({ ...nearCap, contributed: 999_975_000 }, "2026-07-01")).toBe(PF_CONTRIBUTED_MAX_ERROR);
    expect(validatePfUpdateDate(nearCap, "2026-08-01")).toBe(PF_CONTRIBUTED_MAX_ERROR);
    expect(validatePfUpdateDate({ ...nearCap, contributed: 1_000_000_000 }, "2026-06-30")).toBeNull();
  });

  it("only validates recurring EPF and VPF with contributed and an existing balance date", () => {
    for (const inapplicable of [
      { ...row, kind: "ppf" },
      { ...row, contributed: null },
      { ...row, monthly_contribution: null },
      { ...row, balance_date: undefined },
      { ...row, kind: undefined },
    ]) {
      expect(validatePfUpdateDate(inapplicable, "2026-05-31")).toBeNull();
      expect(validatePfUpdateDate(inapplicable, "2026-07-01")).toBeNull();
    }
  });

  it("describes the continuing schedule and roll-forward when applicable", () => {
    expect(pfRecurringNote({ ...row, monthly_contribution: 125_000 })).toBe("Recurring ₹1,25,000.00/mo continues from the new balance date; total deposited updates automatically.");
    expect(pfRecurringNote({ ...row, kind: "vpf", contributed: null })).toBe("Recurring ₹25,000.00/mo continues from the new balance date.");
    expect(pfRecurringNote({ ...row, kind: "ppf" })).toBeNull();
    expect(pfRecurringNote({ ...row, monthly_contribution: null })).toBeNull();
    expect(pfRecurringNote({ kind: "epf" })).toBeNull();
  });
});

describe("update value schemas", () => {
  it("cash allows 0 but not negatives", () => {
    expect(cashUpdateSchema.safeParse({ amount: "0", date: "2026-11-10" }).success).toBe(true);
    const r = cashUpdateSchema.safeParse({ amount: "-1", date: "2026-11-10" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe(CASH_BALANCE_NEGATIVE_ERROR);
  });

  it("pf and other need more than 0 and at most 100 crore", () => {
    expect(moneyUpdateSchema.safeParse({ amount: "0", date: "2026-11-10" }).success).toBe(false);
    const r = moneyUpdateSchema.safeParse({ amount: "2000000000", date: "2026-11-10" });
    expect(r.error?.issues[0].message).toBe(MAX_MONEY_ERROR);
  });

  it("rejects a blank or too early date", () => {
    expect(moneyUpdateSchema.safeParse({ amount: "5", date: "" }).success).toBe(false);
    expect(moneyUpdateSchema.safeParse({ amount: "5", date: "1980-01-01" }).success).toBe(false);
  });

  it("nps units allow 4 decimals, not 5", () => {
    expect(npsUpdateSchema.safeParse({ units: "1.2345", contributed: "10" }).success).toBe(true);
    const r = npsUpdateSchema.safeParse({ units: "1.23456", contributed: "10" });
    expect(r.error?.issues[0].message).toBe("Up to 4 decimal places allowed");
    expect(npsUpdateSchema.safeParse({ units: "1", contributed: "0" }).success).toBe(false);
  });
});
