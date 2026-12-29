"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import {
  AUTH_ERROR_COOKIE,
  PASSKEY_COOKIE,
  PASSKEY_MAX_AGE_SECONDS,
  REFRESH_COOKIE,
  apiAuthFetch,
  clearAuthCookies,
  cookieOptions,
  safeNext,
  setAuthCookies,
  type TokenResponse,
} from "@/lib/auth";

export type AuthFailure = { message: string; description: string | null };

export type PasskeyStart =
  | { ok: true; options: PublicKeyCredentialRequestOptionsJSON }
  | ({ ok: false } & AuthFailure);

/** POSTs to a passkey sign-in endpoint; a refusal comes back with the API's text. */
async function passkeyFetch(
  path: "passkey/options" | "passkey/verify",
  body: unknown,
): Promise<{ ok: true; data: unknown } | ({ ok: false } & AuthFailure)> {
  let res: Response;
  let data: unknown;
  try {
    res = await apiAuthFetch(path, body);
    data = await res.json();
  } catch {
    return {
      ok: false,
      message: "Couldn't reach the server",
      description: "Check your connection and try again.",
    };
  }
  if (!res.ok) {
    const error = (data ?? {}) as { message?: string; description?: string };
    return { ok: false, message: error.message ?? "", description: error.description ?? null };
  }
  return { ok: true, data };
}

/** Starts a passkey sign-in; the challenge id stays in an httpOnly cookie. */
export async function startPasskeySignIn(): Promise<PasskeyStart> {
  const result = await passkeyFetch("passkey/options", {});
  if (!result.ok) return result;
  const { challenge_id, options } = result.data as {
    challenge_id: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  };
  (await cookies()).set(PASSKEY_COOKIE, challenge_id, cookieOptions(PASSKEY_MAX_AGE_SECONDS));
  return { ok: true, options };
}

/** Verifies the browser's assertion, sets the session cookies and redirects. */
export async function finishPasskeySignIn(
  credential: AuthenticationResponseJSON,
  next: string,
): Promise<AuthFailure> {
  const store = await cookies();
  const challengeId = store.get(PASSKEY_COOKIE)?.value ?? "";
  store.delete(PASSKEY_COOKIE);
  const result = await passkeyFetch("passkey/verify", { challenge_id: challengeId, credential });
  if (!result.ok) return { message: result.message, description: result.description };
  setAuthCookies(store, result.data as TokenResponse);
  redirect(safeNext(next));
}

export async function clearAuthError(): Promise<void> {
  (await cookies()).delete(AUTH_ERROR_COOKIE);
}

export async function logout(): Promise<void> {
  const store = await cookies();
  const refresh = store.get(REFRESH_COOKIE)?.value;
  if (refresh) {
    try {
      await apiAuthFetch("logout", { refresh_token: refresh });
    } catch {
      // Cookies are cleared regardless.
    }
  }
  clearAuthCookies(store);
  redirect("/login");
}
