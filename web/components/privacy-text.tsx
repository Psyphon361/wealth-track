"use client";

import { maskRupeeText, usePrivacyHidden } from "@/lib/privacy";

export function PrivacyText({ text }: { text: string }) {
  usePrivacyHidden();
  return <>{maskRupeeText(text)}</>;
}
