"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { attachPrivacyStorageListener, initPrivacyFromStorage } from "@/lib/privacy";

export function PrivacyProvider({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    initPrivacyFromStorage();
    return attachPrivacyStorageListener();
  }, []);

  return children;
}
