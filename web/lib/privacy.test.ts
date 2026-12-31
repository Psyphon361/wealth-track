import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  _resetPrivacyForTest,
  attachPrivacyStorageListener,
  initPrivacyFromStorage,
  isPrivacyHidden,
  maskRupeeText,
  PRIVACY_STORAGE_KEY,
  setPrivacyHidden,
  subscribePrivacy,
  togglePrivacyHidden,
  usePrivacyHidden,
} from "./privacy";

vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useSyncExternalStore: vi.fn(),
}));

function mockBrowser(stored: string | null = null) {
  let value = stored;
  const localStorage = {
    getItem: vi.fn(() => value),
    setItem: vi.fn((key: string, next: string) => {
      if (key === PRIVACY_STORAGE_KEY) value = next;
    }),
  };
  const browser = Object.assign(new EventTarget(), { localStorage });
  vi.stubGlobal("window", browser);
  const storageEvent = (key: string, newValue: string | null) => {
    browser.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
  };
  return { localStorage, storageEvent };
}

beforeEach(_resetPrivacyForTest);
afterEach(() => {
  _resetPrivacyForTest();
  vi.unstubAllGlobals();
});

describe("privacy store", () => {
  it("defaults to visible and works without a browser", () => {
    expect(isPrivacyHidden()).toBe(false);
    expect(initPrivacyFromStorage).not.toThrow();
    expect(attachPrivacyStorageListener()).not.toThrow();
    togglePrivacyHidden();
    expect(isPrivacyHidden()).toBe(true);
    togglePrivacyHidden();
    expect(isPrivacyHidden()).toBe(false);
  });

  it("loads explicitly and persists both settings", () => {
    const { localStorage } = mockBrowser("1");
    expect(isPrivacyHidden()).toBe(false);
    expect(localStorage.getItem).not.toHaveBeenCalled();
    initPrivacyFromStorage();
    expect(isPrivacyHidden()).toBe(true);
    expect(localStorage.getItem).toHaveBeenCalledExactlyOnceWith(PRIVACY_STORAGE_KEY);
    expect(localStorage.setItem).not.toHaveBeenCalled();
    togglePrivacyHidden();
    expect(isPrivacyHidden()).toBe(false);
    expect(localStorage.setItem).toHaveBeenLastCalledWith(PRIVACY_STORAGE_KEY, "0");
    setPrivacyHidden(true);
    expect(isPrivacyHidden()).toBe(true);
    expect(localStorage.setItem).toHaveBeenLastCalledWith(PRIVACY_STORAGE_KEY, "1");
    _resetPrivacyForTest();
    initPrivacyFromStorage();
    expect(isPrivacyHidden()).toBe(true);
  });

  it.each([null, "0", "invalid"])("defaults to visible for stored value %s", (stored) => {
    mockBrowser(stored);
    initPrivacyFromStorage();
    expect(isPrivacyHidden()).toBe(false);
  });

  it("notifies subscribers on changes only and allows unsubscribing", () => {
    const listener = vi.fn();
    const unsubscribe = subscribePrivacy(listener);
    setPrivacyHidden(true);
    setPrivacyHidden(true);
    expect(listener).toHaveBeenCalledTimes(1);
    togglePrivacyHidden();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    togglePrivacyHidden();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("uses a visible server snapshot and reactive client callbacks", () => {
    vi.mocked(useSyncExternalStore).mockImplementationOnce((subscribe, getSnapshot, getServerSnapshot) => {
      expect(subscribe).toBe(subscribePrivacy);
      expect(getServerSnapshot?.()).toBe(false);
      return getSnapshot();
    });
    setPrivacyHidden(true);
    expect(usePrivacyHidden()).toBe(true);
  });

  it("syncs storage events without writing back and detaches on cleanup", () => {
    const { localStorage, storageEvent } = mockBrowser();
    const listener = vi.fn();
    subscribePrivacy(listener);
    const detach = attachPrivacyStorageListener();
    storageEvent("another-key", "1");
    expect(isPrivacyHidden()).toBe(false);
    storageEvent(PRIVACY_STORAGE_KEY, "1");
    expect(isPrivacyHidden()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    storageEvent(PRIVACY_STORAGE_KEY, "0");
    expect(isPrivacyHidden()).toBe(false);
    storageEvent(PRIVACY_STORAGE_KEY, "1");
    storageEvent(PRIVACY_STORAGE_KEY, null);
    expect(isPrivacyHidden()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(4);
    expect(localStorage.setItem).not.toHaveBeenCalled();
    detach();
    storageEvent(PRIVACY_STORAGE_KEY, "1");
    expect(isPrivacyHidden()).toBe(false);
  });

  it("keeps working when localStorage access is denied", () => {
    vi.stubGlobal("window", {
      get localStorage() { throw new Error("denied"); },
    });
    expect(initPrivacyFromStorage).not.toThrow();
    expect(togglePrivacyHidden).not.toThrow();
    expect(isPrivacyHidden()).toBe(true);
    initPrivacyFromStorage();
    expect(isPrivacyHidden()).toBe(true);
    expect(togglePrivacyHidden).not.toThrow();
    expect(isPrivacyHidden()).toBe(false);
  });

  it("resets both state and subscriptions for tests", () => {
    const listener = vi.fn();
    subscribePrivacy(listener);
    setPrivacyHidden(true);
    _resetPrivacyForTest();
    expect(isPrivacyHidden()).toBe(false);
    setPrivacyHidden(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("maskRupeeText", () => {
  it.each([
    ["invested ₹5,000, paid", "invested ₹•••••, paid"],
    ["  ₹1,23,456.78 and ₹0", "  ₹••••• and ₹•••••"],
    ["gain +₹10,000, fee -₹23.50", "gain ₹•••••, fee ₹•••••"],
    ["loss − ₹1,00,000.25", "loss ₹•••••"],
    ["+ ₹20 and - ₹5", "₹••••• and ₹•••••"],
    ["3 holdings, 2026-01-01, +5.85%, 7.25% p.a.", "3 holdings, 2026-01-01, +5.85%, 7.25% p.a."],
  ])("masks %s only when hidden", (input, masked) => {
    expect(maskRupeeText(input)).toBe(input);
    setPrivacyHidden(true);
    expect(maskRupeeText(input)).toBe(masked);
    setPrivacyHidden(false);
    expect(maskRupeeText(input)).toBe(input);
  });
});
