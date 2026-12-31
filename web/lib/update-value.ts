import { canEdit, type EditGuardRow } from "./edit-guards";
import { formatDate, formatINR } from "./format";
import type { AssetType } from "./types";
import {
  PF_BACKDATE_RECURRING_ERROR,
  PF_CONTRIBUTED_MAX_ERROR,
} from "../components/forms/schema";

/** Types with a quick-refresh action (POST /api/assets/{type}/{id}/update-value). */
export type UpdateValueType = "cash" | "pf" | "other" | "nps";

export const STALE_LINE = "Not updated for over 6 months";

const LABELS: Record<UpdateValueType, string> = {
  cash: "Update Balance",
  pf: "Update Balance",
  other: "Update Value",
  nps: "Update Units",
};

export function isUpdateValueType(type: AssetType): type is UpdateValueType {
  return type in LABELS;
}

/** Action label per type, or null for types without the action. */
export function updateValueLabel(type: AssetType): string | null {
  return isUpdateValueType(type) ? LABELS[type] : null;
}

/** The action shows for those four types, and never on a sold or settled holding. */
export function canUpdateValue(type: AssetType, row: EditGuardRow): boolean {
  return isUpdateValueType(type) && canEdit(row);
}

/** The parts of a holding the dialog reads. */
export interface UpdateValueRow {
  balance?: number;
  balance_date?: string;
  current_value?: number;
  value_date?: string;
  units?: number;
  kind?: string | null;
  contributed?: number | null;
  monthly_contribution?: number | null;
}

/** Count first-of-month dates strictly after oldDate and through newDate. */
export function countPfContributionDates(oldDate: string, newDate: string): number {
  const [oldYear, oldMonth] = oldDate.split("-").map(Number);
  const [newYear, newMonth] = newDate.split("-").map(Number);
  return Math.max(0, (newYear - oldYear) * 12 + newMonth - oldMonth);
}

/** Reminder that a quick balance update preserves the recurring schedule. */
export function pfRecurringNote(row: UpdateValueRow): string | null {
  if ((row.kind !== "epf" && row.kind !== "vpf") || row.monthly_contribution == null) {
    return null;
  }
  const base = `Recurring ${formatINR(row.monthly_contribution)}/mo continues from the new balance date`;
  return row.contributed != null ? `${base}; total deposited updates automatically.` : `${base}.`;
}

/** Match the API roll-forward guards using integer paise at the money cap. */
export function validatePfUpdateDate(row: UpdateValueRow, newDate: string): string | null {
  if (
    (row.kind !== "epf" && row.kind !== "vpf") ||
    row.contributed == null ||
    row.monthly_contribution == null ||
    !row.balance_date
  ) {
    return null;
  }
  if (newDate < row.balance_date && countPfContributionDates(newDate, row.balance_date) > 0) {
    return PF_BACKDATE_RECURRING_ERROR;
  }
  if (newDate > row.balance_date) {
    const months = countPfContributionDates(row.balance_date, newDate);
    const projected = Math.round(row.contributed * 100) + months * Math.round(row.monthly_contribution * 100);
    if (projected > 100_000_000_000) return PF_CONTRIBUTED_MAX_ERROR;
  }
  return null;
}

export interface AmountDefaults {
  amount: string;
  date: string;
}

export interface NpsDefaults {
  units: string;
  contributed: string;
}

/** Pre-filled values of the balance/value form; the date is today. */
export function amountDefaults(
  type: "cash" | "pf" | "other",
  row: UpdateValueRow,
  today: string,
): AmountDefaults {
  const n = type === "other" ? row.current_value : row.balance;
  return { amount: n == null ? "" : String(n), date: today };
}

export function npsDefaults(row: UpdateValueRow): NpsDefaults {
  return {
    units: row.units == null ? "" : String(row.units),
    contributed: row.contributed == null ? "" : String(row.contributed),
  };
}

/** Request body per type (field names as the API expects them). */
export function amountBody(
  type: "cash" | "pf" | "other",
  amount: number,
  date: string,
): Record<string, number | string> {
  return type === "other"
    ? { current_value: amount, value_date: date }
    : { balance: amount, balance_date: date };
}

export function npsBody(units: number, contributed: number) {
  return { units, contributed };
}

/** Label of the amount field. */
export function amountLabel(type: "cash" | "pf" | "other"): string {
  return type === "other" ? "Current Value" : "Balance";
}

/** Helper text under the form: the current figure and its as-of date. */
export function currentFigureText(
  type: UpdateValueType,
  row: UpdateValueRow,
): string {
  if (type === "nps") {
    const units = (row.units ?? 0).toLocaleString("en-IN", {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    });
    return `Now ${units} units, ${formatINR(row.contributed ?? 0)} contributed`;
  }
  const amount = type === "other" ? row.current_value : row.balance;
  const date = type === "other" ? row.value_date : row.balance_date;
  const base = `Now ${formatINR(amount ?? 0)}`;
  return date ? `${base} as of ${formatDate(date)}` : base;
}
