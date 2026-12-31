import { formatDate, formatINR } from "./format";
import type { Attention, AttentionMaturing, AttentionSip } from "./types";

/** Rows shown per group before "Show All". */
export const ATTENTION_PREVIEW = 3;

/** Total items needing attention (the true counts, not the capped lists). */
export function attentionTotal(a: Attention): number {
  return a.counts.maturing + a.counts.stale + a.counts.sips;
}

/** Total maturing holdings and stale balances requiring action. */
export function actionCount(a: Attention): number {
  return a.counts.maturing + a.counts.stale;
}

export function maturingSumText(rows: AttentionMaturing[], totalCount: number): string | null {
  const known = rows.filter((r) => r.amount != null);
  if (known.length === 0) return null;

  const paise = known.reduce((acc, r) => acc + Math.round((r.amount as number) * 100), 0);
  const base = formatINR(paise / 100);
  const approx = known.some((r) => r.approximate);
  const unknownCount = rows.length - known.length;
  const capped = totalCount > rows.length;
  let suffix = "";
  if (unknownCount > 0 && capped) {
    suffix = ` (${unknownCount} unknown, first ${rows.length} of ${totalCount})`;
  } else if (unknownCount > 0) {
    suffix = ` (+${unknownCount} unknown)`;
  } else if (capped) {
    suffix = ` (first ${rows.length} of ${totalCount})`;
  }
  return `${approx ? "~" : ""}${base}${suffix}`;
}

export function sipsSumText(rows: AttentionSip[], totalCount: number): string | null {
  if (rows.length === 0) return null;
  const paise = rows.reduce((acc, r) => acc + Math.round(r.amount * 100), 0);
  const base = formatINR(paise / 100);
  return totalCount > rows.length ? `${base} (first ${rows.length} of ${totalCount})` : base;
}

export function maturingStripText(rows: AttentionMaturing[], count: number): string | null {
  if (count <= 0) return null;
  if (rows.length === 0) return `${count} maturing`;
  const sum = maturingSumText(rows, count);
  return sum ? `${count} maturing · ${sum}` : `${count} maturing`;
}

export function staleStripText(count: number): string | null {
  if (count <= 0) return null;
  return `${count} stale ${count === 1 ? "balance" : "balances"}`;
}

export function sipsStripText(rows: AttentionSip[], count: number): string | null {
  if (count <= 0) return null;
  const base = `${count} ${count === 1 ? "SIP" : "SIPs"}`;
  if (rows.length === 0) return base;

  const earliest = rows.reduce((date, row) => row.next_date < date ? row.next_date : date, rows[0].next_date);
  const [y, m, d] = earliest.split("-").map(Number);
  const shortDate = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return count === 1 ? `1 SIP due ${shortDate}` : `${count} SIPs · next ${shortDate}`;
}

export function cappedCountText(shown: number, total: number): string | null {
  if (total <= shown) return null;
  return `Showing ${shown} of ${total}`;
}

/** The first few rows, or all returned rows when expanded. */
export function visibleRows<T>(rows: T[], expanded: boolean): T[] {
  return expanded ? rows : rows.slice(0, ATTENTION_PREVIEW);
}

/** Toggle label, or null when every row already fits: "Show All 5" / "Show Less". */
export function attentionToggleLabel(total: number, expanded: boolean): string | null {
  if (total <= ATTENTION_PREVIEW) return null;
  return expanded ? "Show Less" : `Show All ${total}`;
}

/** "Today", "Tomorrow" or "In 12 days". */
export function daysLeftText(days: number): string {
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** "Matures 7 Jan 2027 · In 12 days". */
export function maturingLine(date: string, days: number): string {
  return `Matures ${formatDate(date)} · ${daysLeftText(days)}`;
}

/** "~₹1,00,000.00" when approximate, "—" when unknown. */
export function maturingAmountText(amount: number | null, approximate: boolean): string {
  if (amount == null) return "—";
  return `${approximate ? "~" : ""}${formatINR(amount)}`;
}

/** "7.25% p.a." or null. */
export function rateText(rate: number | null): string | null {
  return rate == null ? null : `${rate.toFixed(2)}% p.a.`;
}

/** "Last updated 7 Jan 2026". */
export function lastUpdatedText(asOf: string): string {
  return `Last updated ${formatDate(asOf)}`;
}

/** "Due 12 Nov 2026". */
export function dueText(date: string): string {
  return `Due ${formatDate(date)}`;
}

/** Details-page link of a holding. */
export function holdingHref(type: string, id: number): string {
  return `/portfolio/${type}/${id}`;
}

/** SIP fund link, or null when the SIP has no holding. */
export function sipHref(mutualFundId: number | null): string | null {
  return mutualFundId == null ? null : holdingHref("mf", mutualFundId);
}
