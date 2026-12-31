import { afterEach, describe, expect, it } from "vitest";
import {
  formatINR, formatINRCompact, formatINRWhole, formatMarketINR,
  formatPct, formatPersonalNav, formatSignedINR, formatSignedINRWhole,
} from "./format";
import { signedWhole as growthSignedWhole } from "./growth";
import { inr as paidFromINR, paidFromEffect } from "./paid-from";
import { _resetPrivacyForTest, setPrivacyHidden } from "./privacy";
import { signedWhole as returnsSignedWhole, signedPct1 } from "./returns";

afterEach(_resetPrivacyForTest);

describe("formatINRCompact", () => {
  it("uses Indian units", () => {
    expect(formatINRCompact(0)).toBe("₹0");
    expect(formatINRCompact(950)).toBe("₹950");
    expect(formatINRCompact(12000)).toBe("₹12K");
    expect(formatINRCompact(1240000)).toBe("₹12.4L");
    expect(formatINRCompact(10000000)).toBe("₹1Cr");
    expect(formatINRCompact(12500000)).toBe("₹1.3Cr");
  });
  it("keeps the sign", () => {
    expect(formatINRCompact(-250000)).toBe("-₹2.5L");
  });
});

describe("privacy-aware formatting", () => {
  it("preserves Indian grouping and decimal precision when visible", () => {
    expect(formatINR(123456.78)).toBe("₹1,23,456.78");
    expect(formatINRWhole(123456.78)).toBe("₹1,23,457");
    expect(formatSignedINR(123456.78)).toBe("+₹1,23,456.78");
    expect(formatSignedINR(-123456.78)).toBe("-₹1,23,456.78");
    expect(formatSignedINR(0)).toBe("₹0.00");
    expect(formatSignedINRWhole(123456.78)).toBe("+₹1,23,457");
    expect(formatSignedINRWhole(-123456.78)).toBe("-₹1,23,457");
    expect(formatSignedINRWhole(0)).toBe("₹0");
    expect(formatPersonalNav(1234.5)).toBe("1,234.5000");
    expect(formatPersonalNav(1234.56789)).toBe("1,234.5679");
    expect(formatMarketINR(123456.78)).toBe("₹1,23,456.78");
  });

  it.each([123456.78, -123456.78, 0])("masks all personal money and NAV figures for %s", (n) => {
    setPrivacyHidden(true);
    expect(formatINR(n)).toBe("₹•••••");
    expect(formatINRWhole(n)).toBe("₹•••••");
    expect(formatSignedINR(n)).toBe("₹•••••");
    expect(formatSignedINRWhole(n)).toBe("₹•••••");
    expect(formatINRCompact(n)).toBe("₹•••");
    expect(formatPersonalNav(n)).toBe("•••••");
    expect(paidFromINR(n)).toBe("₹•••••");
    expect(growthSignedWhole(n)).toBe("₹•••••");
    expect(returnsSignedWhole(n)).toBe("₹•••••");
  });

  it("keeps market prices and percentages visible and restores personal figures", () => {
    setPrivacyHidden(true);
    expect(formatMarketINR(123456.78)).toBe("₹1,23,456.78");
    expect(formatPct(5.85)).toBe("5.85%");
    expect(signedPct1(-3.14)).toBe("−3.1%");
    expect(paidFromEffect({ id: 1, name: "Savings", balance: 5000 }, 1000)).toBe("Savings: ₹••••• → ₹•••••");
    setPrivacyHidden(false);
    expect(formatINR(123456.78)).toBe("₹1,23,456.78");
    expect(formatPersonalNav(1234.5)).toBe("1,234.5000");
    expect(paidFromINR(225000)).toBe("₹2,25,000");
    expect(paidFromINR(1071.5)).toBe("₹1,071.50");
    expect(growthSignedWhole(-25780)).toBe("-₹25,780");
    expect(returnsSignedWhole(-57000)).toBe("−₹57,000");
  });
});
