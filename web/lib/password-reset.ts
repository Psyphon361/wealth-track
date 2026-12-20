// Password reset helpers. The bad-link text matches api/app/schemas/password_reset.py; it is
// repeated here because a link with no token never reaches the API.
import { z } from "zod";
import {
  EMAIL_ERROR,
  PASSWORD_MAX,
  PASSWORD_MAX_ERROR,
  PASSWORD_MIN,
  PASSWORD_MIN_ERROR,
} from "@/components/forms/schema";

export const RESET_BAD_TOKEN_MESSAGE = "This reset link is invalid or has expired";
export const RESET_BAD_TOKEN_DESCRIPTION = "Request a new one.";

const emailSchema = z.string().trim().pipe(z.email(EMAIL_ERROR));
const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN, PASSWORD_MIN_ERROR)
  .max(PASSWORD_MAX, PASSWORD_MAX_ERROR);

export function checkEmail(value: string): string | null {
  const result = emailSchema.safeParse(value);
  return result.success ? null : result.error.issues[0].message;
}

export function checkNewPassword(value: string): string | null {
  const result = newPasswordSchema.safeParse(value);
  return result.success ? null : result.error.issues[0].message;
}

/** The token from a `#token=...` URL fragment, or null when there is none. */
export function readResetToken(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, "")).get("token") || null;
}
