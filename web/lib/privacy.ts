import { useSyncExternalStore } from "react";

export const PRIVACY_STORAGE_KEY = "wt.privacy";
export const MASKED_INR = "₹•••••";
export const MASKED_INR_COMPACT = "₹•••";
export const MASKED_FIGURE = "•••••";

let hidden = false;
const listeners = new Set<() => void>();

export function isPrivacyHidden(): boolean {
  return hidden;
}

export function subscribePrivacy(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function updateHidden(value: boolean): void {
  if (hidden === value) return;
  hidden = value;
  listeners.forEach((listener) => listener());
}

export function setPrivacyHidden(value: boolean): void {
  updateHidden(value);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRIVACY_STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Keep the preference in memory if persistence is unavailable.
  }
}

export function togglePrivacyHidden(): void {
  setPrivacyHidden(!hidden);
}

/** Read the persisted preference explicitly after hydration. */
export function initPrivacyFromStorage(): void {
  if (typeof window === "undefined") return;
  try {
    updateHidden(window.localStorage.getItem(PRIVACY_STORAGE_KEY) === "1");
  } catch {
    // Keep the in-memory preference if storage cannot be read.
  }
}

/** Keep the preference in sync with other tabs without writing it back. */
export function attachPrivacyStorageListener(): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === PRIVACY_STORAGE_KEY) {
      updateHidden(event.newValue === "1");
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function usePrivacyHidden(): boolean {
  return useSyncExternalStore(subscribePrivacy, isPrivacyHidden, () => false);
}

export function maskRupeeText(text: string): string {
  return hidden ? text.replace(/(?:[+\-−]\s*)?₹\d+(?:,\d+)*(?:\.\d+)?/g, MASKED_INR) : text;
}

export function _resetPrivacyForTest(): void {
  hidden = false;
  listeners.clear();
}
