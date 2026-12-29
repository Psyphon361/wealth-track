// Passkey helpers. Name messages and rules match api/app/schemas/passkeys.py.
export const PASSKEY_NAME_MAX = 40;
export const PASSKEY_NAME_REQUIRED_ERROR = "Enter a name";
export const PASSKEY_NAME_LENGTH_ERROR = "Name is too long (40 characters at most)";

export interface Passkey {
  id: number;
  name: string;
  created_at: string;
  last_used_at: string | null;
}

/** Text for errors that happen inside the browser, where the API has nothing to say. */
export interface BrowserError {
  message: string;
  description: string | null;
}

export const PASSKEY_UNSUPPORTED: BrowserError = {
  message: "Passkeys aren't supported in this browser",
  description: null,
};

const PASSKEY_BROWSER_FAILED: BrowserError = {
  message: "Couldn't use the passkey",
  description: "Try again, or continue with Google.",
};

/** What to show for a failed browser prompt; null when the user cancelled it. */
export function passkeyBrowserError(err: unknown): BrowserError | null {
  const { name, code } = (err ?? {}) as { name?: unknown; code?: unknown };
  if (name === "NotAllowedError" || name === "AbortError" || code === "ERROR_CEREMONY_ABORTED") {
    return null;
  }
  return PASSKEY_BROWSER_FAILED;
}

/** Drop NULs, trim and collapse spaces; returns the cleaned name or the shared error message. */
export function cleanPasskeyName(
  value: string,
): { name: string; error: null } | { name: null; error: string } {
  const name = value.replaceAll("\0", "").split(/\s+/).filter(Boolean).join(" ");
  if (!name) return { name: null, error: PASSKEY_NAME_REQUIRED_ERROR };
  if ([...name].length > PASSKEY_NAME_MAX) return { name: null, error: PASSKEY_NAME_LENGTH_ERROR };
  return { name, error: null };
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

/** "Added 5 Jan 2026 · Last used 6 Jan 2026" (IST dates). */
export function passkeyDates(passkey: Pick<Passkey, "created_at" | "last_used_at">): string {
  const added = `Added ${dateFormat.format(new Date(passkey.created_at))}`;
  const used = passkey.last_used_at
    ? `Last used ${dateFormat.format(new Date(passkey.last_used_at))}`
    : "Never used";
  return `${added} · ${used}`;
}
