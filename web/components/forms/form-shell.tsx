"use client";

import { Loader2 } from "lucide-react";
import { createContext, useContext } from "react";
import { Button } from "@/components/ui/button";
import { DuplicateDialog, type DuplicateDialogProps } from "./duplicate-dialog";
import { FormDisabledContext, useReportBusy } from "./form-disabled";
import {
  PaidFromField,
  ReinvestNote,
  type PaidFromState,
} from "./paid-from-field";

const FormStickyFooterContext = createContext(false);

export function FormStickyFooterProvider({ children }: { children: React.ReactNode }) {
  return (
    <FormStickyFooterContext.Provider value={true}>
      {children}
    </FormStickyFooterContext.Provider>
  );
}

export function FormShell({
  onSubmit,
  saving,
  editing,
  onCancel,
  duplicate,
  paidFrom,
  submitLabel,
  savingLabel,
  children,
}: {
  onSubmit: React.FormEventHandler<HTMLFormElement>;
  saving: boolean;
  editing: boolean;
  onCancel?: () => void;
  /** Duplicate warning dialog state from useAssetSave. */
  duplicate?: DuplicateDialogProps;
  /** The "Paid From" field (and reinvest note) from usePaidFrom. */
  paidFrom?: PaidFromState;
  /** Submit button text when not saving (default: "Add asset" / "Save changes"). */
  submitLabel?: string;
  /** Submit button text while saving (default: "Saving…"). */
  savingLabel?: string;
  children: React.ReactNode;
}) {
  useReportBusy(saving);
  const sticky = useContext(FormStickyFooterContext);
  return (
    <>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <FormDisabledContext.Provider value={saving}>
          <fieldset disabled={saving} className="contents">
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {paidFrom ? <ReinvestNote state={paidFrom} /> : null}
              {children}
              {paidFrom ? <PaidFromField state={paidFrom} /> : null}
            </div>
          </fieldset>
        </FormDisabledContext.Provider>
        <div
          className={sticky
            ? "sticky bottom-[calc(3.5rem+1px+env(safe-area-inset-bottom))] z-10 -mx-5 -mb-4 mt-4 flex items-center gap-2.5 rounded-b-xl border-t border-border/80 bg-card/95 px-5 py-3 backdrop-blur-md md:static md:mx-0 md:mb-0 md:mt-0 md:justify-end md:gap-2 md:rounded-none md:border-t-0 md:bg-transparent md:px-0 md:pt-2 md:pb-0 md:backdrop-blur-none"
            : "flex items-center justify-end gap-2 pt-2"}
        >
          {onCancel ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              disabled={saving}
              className={sticky ? "h-10 flex-1 border border-border/80 md:h-8 md:flex-none md:border-transparent" : undefined}
            >
              Cancel
            </Button>
          ) : null}
          <Button type="submit" disabled={saving} className={sticky ? "h-10 flex-1 md:h-8 md:flex-none" : undefined}>
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {saving
              ? (savingLabel ?? "Saving…")
              : (submitLabel ?? (editing ? "Save changes" : "Add asset"))}
          </Button>
        </div>
      </form>
      {duplicate ? <DuplicateDialog {...duplicate} /> : null}
    </>
  );
}
