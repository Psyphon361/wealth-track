"use client";

import { useActionState, useState } from "react";
import type { FormEvent } from "react";
import { forgotPassword, type PasswordResetState } from "@/app/actions/auth";
import { checkEmail } from "@/lib/password-reset";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCard } from "./auth-card";

const INITIAL: PasswordResetState = { ok: false, message: null, description: null };

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(forgotPassword, INITIAL);
  const [email, setEmail] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const emailError = localError ?? state.fieldErrors?.email;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const found = checkEmail(email);
    setLocalError(found);
    if (found) event.preventDefault();
  }

  return (
    <AuthCard>
      <form action={action} onSubmit={onSubmit} noValidate className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-invalid={emailError ? true : undefined}
            autoFocus
          />
          {emailError ? <p className="text-xs text-destructive">{emailError}</p> : null}
        </div>
        {state.message ? (
          <div
            role={state.ok ? "status" : "alert"}
            className={state.ok ? "space-y-0.5 text-xs" : "space-y-0.5 text-xs text-destructive"}
          >
            <p className="font-medium">{state.message}</p>
            {state.description ? <p>{state.description}</p> : null}
          </div>
        ) : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Sending…" : "Send reset link"}
        </Button>
      </form>
    </AuthCard>
  );
}
