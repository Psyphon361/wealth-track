"use client";

import { useActionState, useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { resetPassword, type PasswordResetState } from "@/app/actions/auth";
import {
  RESET_BAD_TOKEN_DESCRIPTION,
  RESET_BAD_TOKEN_MESSAGE,
  checkNewPassword,
  readResetToken,
} from "@/lib/password-reset";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { AuthCard } from "./auth-card";

const INITIAL: PasswordResetState = { ok: false, message: null, description: null };

function RequestNewLink() {
  return (
    <Link href="/forgot-password" className={cn(buttonVariants({ variant: "outline" }), "w-full")}>
      Request a new link
    </Link>
  );
}

export function ResetPasswordForm() {
  // null until the fragment has been read; "" when the link carries no token.
  const [token, setToken] = useState<string | null>(null);
  const [state, action, pending] = useActionState(
    (_prev: PasswordResetState, formData: FormData) =>
      resetPassword(token ?? "", String(formData.get("password") ?? "")),
    INITIAL,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const passwordError = localError ?? state.fieldErrors?.password;

  useEffect(() => {
    function take() {
      const found = readResetToken(window.location.hash);
      if (!found) {
        // Never drop a captured token: the fragment is empty once it has been cleared.
        setToken((current) => current ?? "");
        return;
      }
      setToken(found);
      const { pathname, search } = window.location;
      window.history.replaceState(null, "", pathname + search);
    }
    // Deferred so the router is ready and keeps the cleared URL.
    const timer = window.setTimeout(take, 0);
    // A second link opened in this tab changes only the fragment.
    window.addEventListener("hashchange", take);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", take);
    };
  }, []);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const found = checkNewPassword(String(data.get("password") ?? ""));
    setLocalError(found);
    if (found) event.preventDefault();
  }

  if (state.ok) {
    return (
      <AuthCard>
        <div role="status" className="space-y-0.5 text-xs">
          <p className="font-medium">{state.message}</p>
          {state.description ? <p>{state.description}</p> : null}
        </div>
        <Link href="/login" className={cn(buttonVariants(), "w-full")}>
          Log in
        </Link>
      </AuthCard>
    );
  }

  if (token === "") {
    return (
      <AuthCard>
        <div role="alert" className="space-y-0.5 text-xs text-destructive">
          <p className="font-medium">{RESET_BAD_TOKEN_MESSAGE}</p>
          <p>{RESET_BAD_TOKEN_DESCRIPTION}</p>
        </div>
        <RequestNewLink />
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <form action={action} onSubmit={onSubmit} noValidate className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              aria-invalid={passwordError ? true : undefined}
              className="pr-9"
              autoFocus
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-1/2 right-0.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((shown) => !shown)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
          </div>
          {passwordError ? <p className="text-xs text-destructive">{passwordError}</p> : null}
        </div>
        {state.message ? (
          <div role="alert" className="space-y-0.5 text-xs text-destructive">
            <p className="font-medium">{state.message}</p>
            {state.description ? <p>{state.description}</p> : null}
          </div>
        ) : null}
        {state.badToken ? <RequestNewLink /> : null}
        <Button type="submit" className="w-full" disabled={pending || token === null}>
          {pending ? "Saving…" : "Set new password"}
        </Button>
      </form>
    </AuthCard>
  );
}
