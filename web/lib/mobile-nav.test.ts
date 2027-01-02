import { describe, expect, it } from "vitest";
import { activeMobileTab } from "./mobile-nav";

describe("activeMobileTab", () => {
  it.each(["dashboard", "portfolio", "analytics", "add"])(
    "matches the exact /%s route",
    (tab) => {
      expect(activeMobileTab(`/${tab}`)).toBe(tab);
    },
  );

  it.each([
    ["/dashboard/summary", "dashboard"],
    ["/portfolio/fd", "portfolio"],
    ["/portfolio/fd/123", "portfolio"],
    ["/analytics/gains", "analytics"],
    ["/analytics/gains/details", "analytics"],
    ["/add/mf", "add"],
  ])("matches nested route %s", (pathname, tab) => {
    expect(activeMobileTab(pathname)).toBe(tab);
  });

  it.each(["dashboard", "portfolio", "analytics", "add"])(
    "matches /%s with a trailing slash",
    (tab) => {
      expect(activeMobileTab(`/${tab}/`)).toBe(tab);
    },
  );

  it.each([
    "/deleted",
    "/deleted/123",
    "/",
    "/login",
    "",
    "/dashboard-extra",
    "/dashboard-extra/summary",
    "/portfolio2",
    "/portfolio2/fd",
    "/analytics-extra",
    "/analyticsExtra/gains",
    "/address",
    "/add-extra/mf",
    "/other/portfolio",
    "/Dashboard",
    "dashboard",
  ])("returns null for non-matching pathname %s", (pathname) => {
    expect(activeMobileTab(pathname)).toBeNull();
  });
});
