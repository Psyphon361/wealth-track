"use client";

import { useEffect, useState, useTransition } from "react";
import { ChevronDown, KeyRound, LogOut, Pencil } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { EditNameDialog } from "@/components/edit-name-dialog";
import { PasskeysDialog } from "@/components/passkeys-dialog";
import { initials } from "@/lib/profile";
import { clearSearchData } from "@/components/search/search-store";
import { Button } from "@/components/ui/button";
import { invalidateNetWorth } from "@/lib/networth-cache";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserMenu() {
  const [email, setEmail] = useState<string | null>(null);
  const [fullName, setFullName] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [passkeys, setPasskeys] = useState(false);
  const [, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((me: { email?: string; full_name?: string | null } | null) => {
        if (!cancelled && me?.email) {
          setEmail(me.email);
          setFullName(me.full_name ?? null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!email) {
    return (
      <div
        aria-hidden
        className="h-8 w-12 shrink-0 rounded-lg border border-border bg-muted/60 animate-pulse motion-reduce:animate-none md:w-32"
      />
    );
  }

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label="Account menu"
            variant="secondary"
            className="group/user-menu h-8 max-w-[220px] shrink-0 gap-2 rounded-lg border border-border bg-card/80 pl-1 pr-2 text-[13px] font-medium text-foreground hover:bg-accent data-popup-open:border-primary/45"
          />
        }
      >
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-[11px] font-semibold text-primary">
          {initials(fullName, email)}
        </span>
        {fullName ? (
          <span className="hidden min-w-0 truncate md:inline">{fullName}</span>
        ) : null}
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-popup-open/user-menu:rotate-180" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-(--anchor-width) min-w-44 rounded-xl p-1"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-1.5">
            {fullName ? (
              <>
                <span
                  className="truncate text-[13px] font-medium text-foreground"
                  title={fullName}
                >
                  {fullName}
                </span>
                <span
                  className="truncate text-xs font-normal text-muted-foreground"
                  title={email}
                >
                  {email}
                </span>
              </>
            ) : (
              <>
                <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground/70">
                  Account
                </span>
                <span
                  className="truncate text-xs font-normal text-muted-foreground"
                  title={email}
                >
                  {email}
                </span>
              </>
            )}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="px-2 py-1.5 text-[13px]"
          onClick={() => setEditing(true)}
        >
          <Pencil className="text-muted-foreground" />
          Edit Name
        </DropdownMenuItem>
        <DropdownMenuItem
          className="px-2 py-1.5 text-[13px]"
          onClick={() => setPasskeys(true)}
        >
          <KeyRound className="text-muted-foreground" />
          Passkeys
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="px-2 py-1.5 text-[13px]"
          onClick={() => {
            clearSearchData();
            invalidateNetWorth();
            startTransition(() => logout());
          }}
        >
          <LogOut />
          Log Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <EditNameDialog
      open={editing}
      onOpenChange={setEditing}
      initialName={fullName}
      onSaved={setFullName}
    />
    <PasskeysDialog open={passkeys} onOpenChange={setPasskeys} />
    </>
  );
}
