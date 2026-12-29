import { describe, expect, it } from "vitest";
import {
  PASSKEY_NAME_LENGTH_ERROR,
  PASSKEY_NAME_REQUIRED_ERROR,
  cleanPasskeyName,
  passkeyBrowserError,
  passkeyDates,
} from "./passkeys";

describe("cleanPasskeyName", () => {
  it("trims, collapses spaces and drops NULs", () => {
    expect(cleanPasskeyName("  My \0  laptop ")).toEqual({ name: "My laptop", error: null });
  });

  it("requires a name", () => {
    expect(cleanPasskeyName("  \0 ").error).toBe(PASSKEY_NAME_REQUIRED_ERROR);
  });

  it("limits the name to 40 characters, counted as code points", () => {
    expect(cleanPasskeyName("a".repeat(40)).error).toBeNull();
    expect(cleanPasskeyName("😀".repeat(40)).error).toBeNull();
    expect(cleanPasskeyName("a".repeat(41)).error).toBe(PASSKEY_NAME_LENGTH_ERROR);
  });
});

describe("passkeyBrowserError", () => {
  it("shows nothing for a cancelled or aborted prompt", () => {
    expect(passkeyBrowserError({ name: "NotAllowedError" })).toBeNull();
    expect(passkeyBrowserError({ name: "AbortError" })).toBeNull();
    expect(passkeyBrowserError({ name: "Error", code: "ERROR_CEREMONY_ABORTED" })).toBeNull();
  });

  it("describes any other failure", () => {
    expect(passkeyBrowserError(new Error("boom"))?.message).toBe("Couldn't use the passkey");
    expect(passkeyBrowserError({ name: "SecurityError" })).not.toBeNull();
  });
});

describe("passkeyDates", () => {
  it("shows IST dates and says when it was never used", () => {
    expect(passkeyDates({ created_at: "2026-01-05T20:00:00Z", last_used_at: null })).toBe(
      "Added 6 Jan 2026 · Never used",
    );
    expect(
      passkeyDates({ created_at: "2026-01-05T06:00:00Z", last_used_at: "2026-02-07T06:00:00Z" }),
    ).toBe("Added 5 Jan 2026 · Last used 7 Feb 2026");
  });
});
