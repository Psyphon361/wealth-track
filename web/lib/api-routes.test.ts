import { describe, expect, it } from "vitest";
import { upstreamPath } from "./api-routes";

describe("upstreamPath", () => {
  it("maps the account routes to /auth", () => {
    expect(upstreamPath(["me"], "PATCH")).toEqual(["auth", "me"]);
    expect(upstreamPath(["passkeys"], "GET")).toEqual(["auth", "passkeys"]);
    expect(upstreamPath(["passkeys"], "POST")).toEqual(["auth", "passkeys"]);
    expect(upstreamPath(["passkeys", "options"], "POST")).toEqual(["auth", "passkeys", "options"]);
    expect(upstreamPath(["passkeys", "7"], "DELETE")).toEqual(["auth", "passkeys", "7"]);
  });

  it("refuses other methods, passkey paths and auth endpoints", () => {
    expect(upstreamPath(["me"], "DELETE")).toBeNull();
    expect(upstreamPath(["passkeys", "7"], "GET")).toBeNull();
    expect(upstreamPath(["passkeys", "verify"], "POST")).toBeNull();
    expect(upstreamPath(["auth", "passkey", "verify"], "POST")).toBeNull();
    expect(upstreamPath(["AUTH", "me"], "GET")).toBeNull();
  });

  it("passes other paths through", () => {
    expect(upstreamPath(["assets", "fd"], "POST")).toEqual(["assets", "fd"]);
  });
});
