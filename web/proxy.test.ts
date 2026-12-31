import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";

function req(path: string, signedIn: boolean): NextRequest {
  const headers: Record<string, string> = signedIn ? { cookie: "wt_refresh=test-refresh" } : {};
  return new NextRequest(`http://localhost${path}`, { headers });
}

function isPassThrough(res: Response): boolean {
  return res.headers.get("x-middleware-next") === "1";
}

describe("proxy: landing page and sign-in redirects", () => {
  it("sends a signed-in visitor on / to /dashboard", () => {
    const res = proxy(req("/", true));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/dashboard");
  });

  it("lets a signed-out visitor see the landing page at /", () => {
    const res = proxy(req("/", false));
    expect(isPassThrough(res)).toBe(true);
  });

  it("sends a signed-out visitor on /dashboard to /login with next", () => {
    const res = proxy(req("/dashboard", false));
    expect(res.status).toBe(307);
    const url = new URL(res.headers.get("location")!);
    expect(url.pathname).toBe("/login");
    expect(url.searchParams.get("next")).toBe("/dashboard");
  });

  it("lets a signed-in visitor on /dashboard through", () => {
    expect(isPassThrough(proxy(req("/dashboard", true)))).toBe(true);
  });

  it("sends /welcome to / permanently", () => {
    const res = proxy(req("/welcome", false));
    expect(res.status).toBe(308);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/");
  });

  it.each([
    "/manifest.webmanifest",
    "/apple-icon.png",
    "/icon.svg",
    "/icon-192.png",
    "/icon-512.png",
    "/icon-maskable-512.png",
  ])("lets %s through with or without a session", (path) => {
    expect(isPassThrough(proxy(req(path, false)))).toBe(true);
    expect(isPassThrough(proxy(req(path, true)))).toBe(true);
  });
});
