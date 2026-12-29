"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  browserSupportsWebAuthn,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from "@simplewebauthn/browser";
import { Loader2, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, apiDelete, apiGet, apiPost, toApiMessage, type ApiMessage } from "@/lib/api";
import { notify } from "@/lib/notify";
import {
  PASSKEY_UNSUPPORTED,
  cleanPasskeyName,
  passkeyBrowserError,
  passkeyDates,
  type BrowserError,
  type Passkey,
} from "@/lib/passkeys";

export function PasskeysDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Passkeys</DialogTitle>
        </DialogHeader>
        {open ? <Passkeys onBusyChange={setBusy} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Passkeys({ onBusyChange }: { onBusyChange: (busy: boolean) => void }) {
  const [items, setItems] = useState<Passkey[] | null>(null);
  const [loadError, setLoadError] = useState<ApiMessage | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [browserError, setBrowserError] = useState<BrowserError | null>(null);
  const [adding, setAdding] = useState(false);
  // The target is kept after closing so the text doesn't change during the exit animation.
  const [target, setTarget] = useState<Passkey | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const busy = adding || removing;

  useEffect(() => {
    let cancelled = false;
    apiGet<Passkey[]>("/passkeys")
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(toApiMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);

  function change(value: string) {
    setName(value);
    setNameError(cleanPasskeyName(value).error);
  }

  async function register(passkeyName: string) {
    const { challenge_id, options } = await apiPost<{
      challenge_id: string;
      options: PublicKeyCredentialCreationOptionsJSON;
    }>("/passkeys/options", {});
    let credential;
    try {
      credential = await startRegistration({ optionsJSON: options });
    } catch (err) {
      setBrowserError(passkeyBrowserError(err));
      return;
    }
    const data = await apiPost<ApiMessage & { passkey: Passkey }>("/passkeys", {
      challenge_id,
      credential,
      name: passkeyName,
    });
    notify.success(data);
    setItems((list) => [...(list ?? []), data.passkey]);
    setName("");
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBrowserError(null);
    const result = cleanPasskeyName(name);
    if (result.error !== null) {
      setNameError(result.error);
      return;
    }
    if (!browserSupportsWebAuthn()) {
      setBrowserError(PASSKEY_UNSUPPORTED);
      return;
    }
    setAdding(true);
    try {
      await register(result.name);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && Array.isArray(err.detail)) {
        const item = (err.detail as { loc?: unknown[]; msg?: string }[]).find(
          (d) => d.loc?.includes("name") && d.msg,
        );
        if (item?.msg) {
          setNameError(item.msg);
          return;
        }
      }
      notify.error(err);
    } finally {
      setAdding(false);
    }
  }

  async function remove(passkey: Passkey) {
    setRemoving(true);
    try {
      notify.success(await apiDelete(`/passkeys/${passkey.id}`));
      setItems((list) => list?.filter((p) => p.id !== passkey.id) ?? null);
    } catch (err) {
      notify.error(err);
      // Already removed elsewhere: drop it from the list too.
      if (err instanceof ApiError && err.status === 404) {
        setItems((list) => list?.filter((p) => p.id !== passkey.id) ?? null);
      }
    } finally {
      setRemoving(false);
      setConfirming(false);
    }
  }

  if (loadError) {
    return (
      <div role="alert" className="space-y-0.5 text-xs text-destructive">
        <p className="font-medium">{loadError.message}</p>
        {loadError.description ? <p>{loadError.description}</p> : null}
      </div>
    );
  }

  if (!items) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading passkeys">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">No passkeys yet.</p>
      ) : (
        <ul className="max-h-64 divide-y divide-border overflow-y-auto">
          {items.map((passkey) => (
            <li key={passkey.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium" title={passkey.name}>
                  {passkey.name}
                </p>
                <p className="text-xs text-muted-foreground">{passkeyDates(passkey)}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-destructive"
                aria-label={`Remove ${passkey.name}`}
                disabled={busy}
                onClick={() => {
                  setTarget(passkey);
                  setConfirming(true);
                }}
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} noValidate className="space-y-1.5">
        <Label htmlFor="passkey-name">New Passkey Name</Label>
        <div className="flex gap-2">
          <Input
            id="passkey-name"
            type="text"
            value={name}
            onChange={(e) => change(e.target.value)}
            autoComplete="off"
            disabled={busy}
            aria-invalid={nameError ? true : undefined}
            className="text-base md:text-sm"
          />
          <Button type="submit" disabled={busy}>
            {adding ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {adding ? "Adding…" : "Add Passkey"}
          </Button>
        </div>
        {nameError ? <p className="text-xs text-destructive">{nameError}</p> : null}
        {browserError ? (
          <div role="alert" className="space-y-0.5 text-xs text-destructive">
            <p className="font-medium">{browserError.message}</p>
            {browserError.description ? <p>{browserError.description}</p> : null}
          </div>
        ) : null}
      </form>
      <AlertDialog
        open={confirming}
        onOpenChange={(open) => {
          if (!open && !removing) setConfirming(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {target?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              You can no longer sign in with it. This also signs you out on other devices.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={removing}
              onClick={() => {
                if (target) void remove(target);
              }}
            >
              {removing ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
              {removing ? "Removing…" : "Remove"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
