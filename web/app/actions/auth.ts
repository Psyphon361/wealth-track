"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  AUTH_ERROR_COOKIE,
  REFRESH_COOKIE,
  apiAuthFetch,
  clearAuthCookies,
  safeNext,
  setAuthCookies,
  type TokenResponse,
} from "@/lib/auth";

export type AuthState = {
  message: string | null;
  description: string | null;
  fieldErrors?: { email?: string; password?: string; full_name?: string };
};

const INITIAL_OK: AuthState = { message: null, description: null };

export type PasswordResetState = {
  ok: boolean;
  badToken?: boolean;
  message: string | null;
  description: string | null;
  fieldErrors?: { email?: string; password?: string };
};

async function submitPasswordReset(
  path: "forgot-password" | "reset-password",
  payload: Record<string, string>,
): Promise<PasswordResetState> {
  let res: Response;
  let data: unknown;
  try {
    res = await apiAuthFetch(path, payload);
    data = await res.json();
  } catch {
    return {
      ok: false,
      message: "Couldn't reach the server",
      description: "Check your connection and try again.",
    };
  }

  const body = (data ?? {}) as { message?: string; description?: string; detail?: unknown };
  const fieldErrors: NonNullable<PasswordResetState["fieldErrors"]> = {};
  if (res.status === 422 && Array.isArray(body.detail)) {
    for (const item of body.detail as { loc?: unknown[]; msg?: string }[]) {
      const field = item.loc?.[1];
      if ((field === "email" || field === "password") && item.msg && !fieldErrors[field]) {
        fieldErrors[field] = item.msg;
      }
    }
  }
  return {
    ok: res.ok,
    // The reset endpoint answers 400 only for a bad, expired or used token.
    badToken: path === "reset-password" && res.status === 400,
    message: body.message ?? null,
    description: body.description ?? null,
    fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
  };
}

export async function forgotPassword(
  _prev: PasswordResetState,
  formData: FormData,
): Promise<PasswordResetState> {
  const email = formData.get("email");
  return submitPasswordReset("forgot-password", {
    email: typeof email === "string" ? email.trim() : "",
  });
}

export async function resetPassword(token: string, password: string): Promise<PasswordResetState> {
  const result = await submitPasswordReset("reset-password", { token, password });
  // The API has revoked every session, so drop this browser's cookies too.
  if (result.ok) clearAuthCookies(await cookies());
  return result;
}

async function submit(path: "login" | "signup", formData: FormData): Promise<AuthState> {
  const email = formData.get("email");
  const password = formData.get("password");
  const next = formData.get("next");

  let res: Response;
  try {
    const payload: Record<string, string> = {
      email: typeof email === "string" ? email.trim() : "",
      password: typeof password === "string" ? password : "",
    };
    const fullName = formData.get("full_name");
    if (path === "signup" && typeof fullName === "string" && fullName.trim()) {
      payload.full_name = fullName.trim();
    }
    res = await apiAuthFetch(path, payload);
  } catch {
    return {
      message: "Couldn't reach the server",
      description: "Check your connection and try again.",
    };
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const body = (data ?? {}) as {
      message?: string;
      description?: string;
      detail?: unknown;
    };
    const fieldErrors: NonNullable<AuthState["fieldErrors"]> = {};
    if (res.status === 422 && Array.isArray(body.detail)) {
      for (const item of body.detail as { loc?: unknown[]; msg?: string }[]) {
        const field = item.loc?.[1];
        if ((field === "email" || field === "password" || field === "full_name") && item.msg && !fieldErrors[field]) {
          fieldErrors[field] = item.msg;
        }
      }
    }
    return {
      message: body.message ?? null,
      description: body.description ?? null,
      fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
    };
  }

  setAuthCookies(await cookies(), data as TokenResponse);
  redirect(safeNext(typeof next === "string" ? next : null));
  return INITIAL_OK;
}

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  return submit("login", formData);
}

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  return submit("signup", formData);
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
