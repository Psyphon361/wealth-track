import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { REFRESH_COOKIE } from "@/lib/auth";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname === "/api" || pathname.startsWith("/api/");
  const hasRefresh = Boolean(request.cookies.get(REFRESH_COOKIE)?.value);

  if (isApi) {
    // The access cookie expires after 15 min and the browser drops it; the route
    // handler refreshes it from the refresh cookie, so only the refresh cookie is required.
    if (hasRefresh) return NextResponse.next();
    return NextResponse.json(
      { message: "Not logged in", description: "Log in to continue.", detail: "Unauthorized" },
      { status: 401 },
    );
  }

  if (pathname === "/auth/google/start" || pathname === "/auth/google/callback") {
    return NextResponse.next();
  }

  // Public files and app metadata routes (icons, manifest.webmanifest) need no session.
  if (/\.[a-z0-9]+$/i.test(pathname)) return NextResponse.next();

  // The landing page is for signed-out visitors; signed-in visitors go to the app.
  // /welcome is the old address.
  if (pathname === "/welcome" || pathname.startsWith("/welcome/")) {
    return NextResponse.redirect(new URL("/", request.url), 308);
  }
  if (pathname === "/") {
    if (hasRefresh) return NextResponse.redirect(new URL("/dashboard", request.url));
    return NextResponse.next();
  }

  // /signup is the old address; accounts are created by signing in.
  if (pathname === "/signup" || pathname.startsWith("/signup/")) {
    const login = new URL("/login", request.url);
    const next = request.nextUrl.searchParams.get("next");
    if (next) login.searchParams.set("next", next);
    return NextResponse.redirect(login);
  }

  const isAuthPage = pathname === "/login" || pathname.startsWith("/login/");
  if (isAuthPage) {
    if (hasRefresh) return NextResponse.redirect(new URL("/dashboard", request.url));
    return NextResponse.next();
  }
  if (hasRefresh) return NextResponse.next();

  const url = new URL("/login", request.url);
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image|favicon\\.ico$).*)"],
};
