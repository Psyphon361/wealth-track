export type MobileNavTab = "dashboard" | "portfolio" | "analytics" | "add";

const tabs: MobileNavTab[] = ["dashboard", "portfolio", "analytics", "add"];

export function activeMobileTab(pathname: string): MobileNavTab | null {
  return tabs.find((tab) => pathname === `/${tab}` || pathname.startsWith(`/${tab}/`)) ?? null;
}
