import { describe, expect, it } from "vitest";
import {
  EMAIL_ERROR,
  PASSWORD_MAX_ERROR,
  PASSWORD_MIN_ERROR,
} from "@/components/forms/schema";
import { checkEmail, checkNewPassword, readResetToken } from "./password-reset";

describe("checkEmail", () => {
  it("accepts an address, ignoring outer spaces", () => {
    expect(checkEmail(" a@b.co ")).toBeNull();
  });
  it("rejects blank and malformed values", () => {
    expect(checkEmail("")).toBe(EMAIL_ERROR);
    expect(checkEmail("a@b")).toBe(EMAIL_ERROR);
  });
});

describe("checkNewPassword", () => {
  it("allows 10 to 128 characters", () => {
    expect(checkNewPassword("a".repeat(10))).toBeNull();
    expect(checkNewPassword("a".repeat(128))).toBeNull();
  });
  it("rejects shorter and longer values", () => {
    expect(checkNewPassword("a".repeat(9))).toBe(PASSWORD_MIN_ERROR);
    expect(checkNewPassword("a".repeat(129))).toBe(PASSWORD_MAX_ERROR);
  });
});

describe("readResetToken", () => {
  it("reads the token from the fragment", () => {
    expect(readResetToken("#token=abc-DEF_123")).toBe("abc-DEF_123");
  });
  it("returns null without a token", () => {
    expect(readResetToken("")).toBeNull();
    expect(readResetToken("#")).toBeNull();
    expect(readResetToken("#token=")).toBeNull();
    expect(readResetToken("#other=1")).toBeNull();
  });
});
