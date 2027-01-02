"use client";

import { usePrivacyHidden, MASKED_FIGURE } from "@/lib/privacy";

import { useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import {
  caretAfterChars,
  formatIndianNumber,
  sanitizeNumber,
} from "./number-format";
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";
import { cn } from "cn";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatDate } from "@/lib/format";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MAX_NOTES, MAX_TEXT, MIN_DATE, SOLD_IN_PART_ERROR } from "./schema";
import { useFieldReadOnly, useFormDisabled } from "./form-disabled";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type Option = { value: string; label: string };

const SMALL_WORDS = new Set(["a", "an", "the", "of", "in", "on", "to", "by", "and", "or"]);

/** Title Case for dropdown option labels; acronyms and digits stay as is. */
export function titleCase(text: string): string {
  let first = true;
  return text.replace(/[A-Za-z][A-Za-z']*/g, (word, offset: number) => {
    const isFirst = first;
    first = false;
    if (word === word.toUpperCase()) return word;
    const afterHyphen = offset > 0 && text[offset - 1] === "-";
    if (!isFirst && !afterHyphen && SMALL_WORDS.has(word.toLowerCase())) return word;
    return word[0].toUpperCase() + word.slice(1);
  });
}

export function toOptions<K extends string>(
  labels: Record<K, string>,
): Option[] {
  return (Object.keys(labels) as K[]).map((value) => ({
    value,
    label: titleCase(labels[value]),
  }));
}

interface FieldProps<TIn extends FieldValues, TOut> {
  control: Control<TIn, unknown, TOut>;
  name: Path<TIn>;
  label: string;
  required?: boolean;
}

export function Label({
  id,
  label,
  required,
}: {
  id: string;
  label: string;
  required?: boolean;
}) {
  return (
    <FieldLabel
      htmlFor={id}
      className="text-xs font-normal text-muted-foreground"
    >
      {label}
      {required ? null : (
        <span className="text-[10px] tracking-wide text-muted-foreground/60 uppercase">
          optional
        </span>
      )}
    </FieldLabel>
  );
}

export function FormError({
  error,
}: {
  error: { message?: string } | undefined;
}) {
  return <FieldError errors={[error]} className="text-xs text-destructive" />;
}

interface GroupedInputProps extends Omit<
  React.ComponentProps<typeof Input>,
  "value" | "onChange" | "type"
> {
  value: string;
  onValueChange: (raw: string) => void;
  decimals: number;
}

/** Text input showing Indian digit grouping; reports the plain number string. */
function GroupedInput({
  value,
  onValueChange,
  decimals,
  onKeyDown,
  ref,
  ...props
}: GroupedInputProps) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);
  const display = formatIndianNumber(sanitizeNumber(value, decimals));

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (el && caret.current !== null && document.activeElement === el) {
      el.setSelectionRange(caret.current, caret.current);
    }
    caret.current = null;
  });

  useImperativeHandle(ref, () => innerRef.current as HTMLInputElement);

  return (
    <Input
      {...props}
      ref={innerRef}
      value={display}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        const el = e.currentTarget;
        const pos = el.selectionStart;
        if (pos === null || pos !== el.selectionEnd) return;
        // Skip over a comma so Backspace/Delete removes the adjacent digit.
        if (e.key === "Backspace" && el.value[pos - 1] === ",") {
          el.setSelectionRange(pos - 1, pos - 1);
        } else if (e.key === "Delete" && el.value[pos] === ",") {
          el.setSelectionRange(pos + 1, pos + 1);
        }
      }}
      onChange={(e) => {
        const typed = e.target.value;
        const pos = e.target.selectionStart ?? typed.length;
        const kept = sanitizeNumber(typed.slice(0, pos), decimals).length;
        const raw = sanitizeNumber(typed, decimals);
        caret.current = caretAfterChars(
          formatIndianNumber(raw),
          Math.min(kept, raw.length),
        );
        onValueChange(raw);
      }}
    />
  );
}

export function TextField<TIn extends FieldValues, TOut>({
  control,
  name,
  label,
  required,
  inputMode,
  adornment,
  decimals,
  maxLength,
  uppercase,
  hint,
  placeholder,
}: FieldProps<TIn, TOut> & {
  /** Muted helper text under the input. */
  hint?: string | null;
  /** Placeholder shown while the input is empty. */
  placeholder?: string;
  inputMode?: "decimal" | "numeric";
  adornment?: "₹" | "%";
  /** When set, groups digits Indian-style, allowing this many decimal places. */
  decimals?: number;
  /** Max characters for text inputs (defaults to 200). */
  maxLength?: number;
  /** Force uppercase as the user types. */
  uppercase?: boolean;
}) {
  const privacyHidden = usePrivacyHidden();
  const numeric = inputMode !== undefined;
  const readOnly = useFieldReadOnly(name);
  const locked = useFormDisabled() || readOnly;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className="gap-1.5">
          <Label id={name} label={label} required={required} />
          <div className="relative">
            {readOnly && adornment === "₹" && privacyHidden ? (
              <Input
                id={name}
                value={MASKED_FIGURE}
                disabled
                className="num pl-6 text-right"
              />
            ) : decimals !== undefined ? (
              <GroupedInput
                id={name}
                inputMode={inputMode}
                name={field.name}
                ref={field.ref}
                onBlur={field.onBlur}
                onValueChange={field.onChange}
                value={String(field.value ?? "")}
                placeholder={placeholder}
                disabled={locked}
                decimals={decimals}
                aria-invalid={fieldState.invalid}
                className={cn(
                  "num text-right",
                  adornment === "₹" && "pl-6",
                  adornment === "%" && "pr-6",
                )}
              />
            ) : (
              <Input
                id={name}
                inputMode={inputMode}
                name={field.name}
                ref={field.ref}
                onBlur={field.onBlur}
                onChange={(e) =>
                  field.onChange(
                    uppercase ? e.target.value.toUpperCase() : e.target.value,
                  )
                }
                value={String(field.value ?? "")}
                placeholder={placeholder}
                disabled={locked}
                maxLength={maxLength ?? MAX_TEXT}
                aria-invalid={fieldState.invalid}
                className={cn(
                  numeric && "num text-right",
                  adornment === "₹" && "pl-6",
                  adornment === "%" && "pr-6",
                )}
              />
            )}
            {adornment ? (
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none absolute top-1/2 -translate-y-1/2 text-xs text-muted-foreground",
                  adornment === "₹" ? "left-2.5" : "right-2.5",
                )}
              >
                {adornment}
              </span>
            ) : null}
          </div>
          {readOnly ? (
            <p className="text-[11px] text-muted-foreground">{SOLD_IN_PART_ERROR}</p>
          ) : hint ? (
            <p className="text-[11px] text-muted-foreground">{hint}</p>
          ) : null}
          <FormError error={fieldState.error} />
        </Field>
      )}
    />
  );
}

export function SelectField<TIn extends FieldValues, TOut>({
  control,
  name,
  label,
  required,
  options,
  onChange,
  placeholder,
}: FieldProps<TIn, TOut> & {
  options: Option[];
  /** Called with the new value after the field changes. */
  onChange?: (value: string) => void;
  /** Shown while no option is chosen (the field value is ""). */
  placeholder?: string;
}) {
  const readOnly = useFieldReadOnly(name);
  const locked = useFormDisabled() || readOnly;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className="gap-1.5">
          <Label id={name} label={label} required={required} />
          <Select
            items={options}
            value={
              placeholder && !field.value ? null : String(field.value ?? "")
            }
            disabled={locked}
            onValueChange={(v) => {
              field.onChange(v ?? "");
              onChange?.(v ?? "");
            }}
          >
            <SelectTrigger
              id={name}
              className="w-full"
              aria-invalid={fieldState.invalid}
              onBlur={field.onBlur}
            >
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {readOnly ? (
            <p className="text-[11px] text-muted-foreground">{SOLD_IN_PART_ERROR}</p>
          ) : null}
          <FormError error={fieldState.error} />
        </Field>
      )}
    />
  );
}

export function NotesField<TIn extends FieldValues, TOut>({
  control,
  name,
}: Pick<FieldProps<TIn, TOut>, "control" | "name">) {
  const locked = useFormDisabled();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid} className="gap-1.5">
          <Label id={name} label="Notes" />
          <Textarea
            id={name}
            name={field.name}
            ref={field.ref}
            onBlur={field.onBlur}
            onChange={field.onChange}
            value={String(field.value ?? "")}
            aria-invalid={fieldState.invalid}
            disabled={locked}
            rows={2}
            maxLength={MAX_NOTES}
          />
          <FormError error={fieldState.error} />
        </Field>
      )}
    />
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

function parseISODate(value: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DATE_START_YEAR = 1990;

export function DateField<TIn extends FieldValues, TOut>({
  control,
  name,
  label,
  required,
  maxDate,
  toYear,
}: FieldProps<TIn, TOut> & {
  /** Latest selectable date (ISO); later days are disabled. */
  maxDate?: string;
  /** Last year offered in the year dropdown (default: current year + 40). */
  toYear?: number;
}) {
  const [open, setOpen] = useState(false);
  const readOnly = useFieldReadOnly(name);
  const locked = useFormDisabled() || readOnly;
  const endYear = Math.max(toYear ?? 0, new Date().getFullYear() + 40);
  const minParsed = parseISODate(MIN_DATE);
  const maxParsed = maxDate ? parseISODate(maxDate) : undefined;
  const disabled = [
    ...(minParsed ? [{ before: minParsed }] : []),
    ...(maxParsed ? [{ after: maxParsed }] : []),
  ];
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const value = String(field.value ?? "");
        const selected = parseISODate(value);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayDisabled = (minParsed !== undefined && today < minParsed)
          || (maxParsed !== undefined && today > maxParsed);
        return (
          <Field data-invalid={fieldState.invalid} className="gap-1.5">
            <Label id={name} label={label} required={required} />
            <Popover open={open && !locked} onOpenChange={setOpen}>
              <PopoverTrigger
                render={
                  <Button
                    id={name}
                    ref={field.ref}
                    type="button"
                    variant="outline"
                    disabled={locked}
                    aria-invalid={fieldState.invalid}
                    onBlur={field.onBlur}
                    className="h-8 w-full justify-start rounded-lg px-2.5 font-normal aria-invalid:border-destructive"
                  />
                }
              >
                <CalendarDays className="size-4 text-muted-foreground" />
                {selected ? (
                  <span className="num">{formatDate(value)}</span>
                ) : (
                  <span className="text-muted-foreground">Pick a date</span>
                )}
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0">
                <Calendar
                  mode="single"
                  captionLayout="dropdown"
                  weekStartsOn={1}
                  startMonth={new Date(DATE_START_YEAR, 0)}
                  endMonth={new Date(endYear, 11)}
                  defaultMonth={selected}
                  disabled={disabled}
                  selected={selected}
                  onSelect={(d) => {
                    if (d) field.onChange(toISODate(d));
                    setOpen(false);
                  }}
                />
                <div className="border-t border-border/80 p-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-full text-xs font-medium text-primary hover:bg-primary/10 hover:text-primary"
                    disabled={todayDisabled}
                    onClick={() => {
                      field.onChange(toISODate(today));
                      setOpen(false);
                    }}
                  >
                    Today
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            {readOnly ? (
              <p className="text-[11px] text-muted-foreground">{SOLD_IN_PART_ERROR}</p>
            ) : null}
            <FormError error={fieldState.error} />
          </Field>
        );
      }}
    />
  );
}
