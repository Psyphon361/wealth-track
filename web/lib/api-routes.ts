// Which FastAPI path the same-origin proxy (app/api/[...path]) may call for a browser request.

/**
 * Upstream path segments for /api/<path>, or null when the route isn't exposed.
 * Auth endpoints are reachable only through server actions, except the account
 * ones listed here: /api/me and /api/passkeys map to /api/auth/*.
 */
export function upstreamPath(path: string[], method: string): string[] | null {
  const [first, second] = path;
  if (path.length === 1 && first === "me") {
    return method === "GET" || method === "PATCH" ? ["auth", "me"] : null;
  }
  if (first === "passkeys") {
    const allowed =
      (path.length === 1 && (method === "GET" || method === "POST")) ||
      (path.length === 2 && second === "options" && method === "POST") ||
      (path.length === 2 && /^\d+$/.test(second) && method === "DELETE");
    return allowed ? ["auth", ...path] : null;
  }
  return first.toLowerCase() === "auth" ? null : path;
}
