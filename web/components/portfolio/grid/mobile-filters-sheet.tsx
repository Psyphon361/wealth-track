"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { SheetClose, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { sanitizeNumber } from "@/components/forms/number-format";
import { formatDate } from "@/lib/format";
import type { FacetValue } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { FacetOption } from "./faceted-filter";
import type { FacetFilterDef, FilterDef } from "./types";
import type { FilterPatch, HoldingsFilters } from "./use-holdings-query";

export function facetOptions(
  def: FacetFilterDef,
  values: FacetValue[],
  selected: string[],
): FacetOption<string>[] {
  const counts = new Map(values.map((v) => [v.value, v.count]));
  const known = def.labels ? Object.keys(def.labels) : values.map((v) => v.value);
  const all = [...known, ...selected.filter((s) => !known.includes(s))];
  return all
    .filter((v) => counts.has(v) || selected.includes(v))
    .map((v) => ({ value: v, label: def.labels?.[v] ?? v, count: counts.get(v) ?? 0 }));
}

function MobileFacet({ title, options, selected, onChange }: {
  title: string;
  options: FacetOption<string>[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const searchable = options.length > 8;
  const visible = searchable
    ? options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  return (
    <section className="space-y-2">
      <h3 className="font-medium">{title}</h3>
      {searchable && (
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search…"
          aria-label={`Search ${title}`}
        />
      )}
      <div className="flex flex-wrap gap-1.5">
        {visible.map(({ value, label, count }) => {
          const active = selected.includes(value);
          return (
            <Button
              type="button"
              key={value}
              variant="outline"
              aria-pressed={active}
              onClick={() => onChange(active ? selected.filter((v) => v !== value) : [...selected, value])}
              className={cn(
                "h-auto min-h-8 max-w-full rounded-full py-1 text-left whitespace-normal wrap-anywhere",
                active && "border-emerald-600/50 bg-emerald-600/15 text-foreground dark:border-primary/50 dark:bg-primary/15",
              )}
            >
              <span className="min-w-0 wrap-anywhere">{label} ({count})</span>
            </Button>
          );
        })}
        {visible.length === 0 && <p className="text-muted-foreground">No options</p>}
      </div>
    </section>
  );
}

function PercentInput({ title, label, value, onChange }: {
  title: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-muted-foreground">
      {label}
      <span className="relative">
        <Input
          value={value}
          inputMode="decimal"
          placeholder="Any"
          aria-label={`${title} ${label}`}
          className="num pr-7 text-[16px] md:text-sm"
          onChange={(event) => onChange(sanitizeNumber(event.target.value, 2))}
        />
        <span aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2">%</span>
      </span>
    </label>
  );
}

function parseISODate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return undefined;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function toISODate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function DateButton({ label, value, open, onClick }: {
  label: string;
  value: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 text-muted-foreground">
      {label}
      <Button
        type="button"
        variant="outline"
        aria-expanded={open}
        aria-label={`${label}: ${value ? formatDate(value) : "Any"}`}
        onClick={onClick}
        className="h-auto min-h-8 justify-start px-2 py-1 font-normal whitespace-normal"
      >
        <CalendarDays aria-hidden className="size-3.5 text-muted-foreground" />
        {value ? formatDate(value) : "Any"}
      </Button>
    </div>
  );
}

type Bounds = [string, string];
type RangeDef = Exclude<FilterDef, FacetFilterDef>;

function boundKeys(def: RangeDef): Bounds {
  return def.kind === "range" ? [def.minKey, def.maxKey] : [def.fromKey, def.toKey];
}

interface SheetProps {
  defs: FilterDef[];
  filters: HoldingsFilters;
  facets: Record<string, FacetValue[]>;
  hasFilters: boolean;
  onFilters: (patch: FilterPatch) => void;
  onReset: () => void;
}

function FilterBody({ defs, filters, facets, hasFilters, onFilters, onReset }: SheetProps) {
  const [drafts, setDrafts] = useState<Record<string, Bounds>>({});
  const [openCalendar, setOpenCalendar] = useState<string | null>(null);
  const [previousParams, setPreviousParams] = useState(filters.params);

  // When URL bounds change (including Back/Forward), discard their old drafts.
  // Unrelated facet changes and committed ranges preserve other drafts.
  if (filters.params !== previousParams) {
    setPreviousParams(filters.params);
    const next = { ...drafts };
    for (const def of defs) {
      if (def.kind === "facet") continue;
      const [loKey, hiKey] = boundKeys(def);
      if ([loKey, hiKey].some((key) => filters.params[key]?.[0] !== previousParams[key]?.[0])) {
        delete next[loKey];
        if (openCalendar === loKey || openCalendar === hiKey) setOpenCalendar(null);
      }
    }
    setDrafts(next);
  }

  const dirty = Object.entries(drafts).some(([key, values]) => {
    const def = defs.find((def): def is RangeDef => def.kind !== "facet" && boundKeys(def)[0] === key);
    return def && boundKeys(def).some((bound, i) => (filters.params[bound]?.[0] ?? "") !== values[i]);
  });

  function renderRange(def: RangeDef) {
    const [loKey, hiKey] = boundKeys(def);
    const committed: Bounds = [filters.params[loKey]?.[0] ?? "", filters.params[hiKey]?.[0] ?? ""];
    const [lo, hi] = drafts[loKey] ?? committed;
    const date = def.kind === "date";
    const inverted = lo !== "" && hi !== "" && (date ? lo > hi : Number(lo) > Number(hi));
    const invalidNumber = !date && [lo, hi].some((v) => v !== "" && !Number.isFinite(Number(v)));
    const calendarOpen = date && (openCalendar === loKey || openCalendar === hiKey);
    const selected = calendarOpen ? parseISODate(openCalendar === loKey ? lo : hi) : undefined;
    const setBounds = (values: Bounds) => setDrafts((prev) => ({ ...prev, [loKey]: values }));
    const commit = (a: string, b: string) => {
      setBounds([a, b]);
      if (calendarOpen) setOpenCalendar(null);
      onFilters({ params: { [loKey]: a ? [a] : [], [hiKey]: b ? [b] : [] } });
    };

    return (
      <section key={loKey} className="space-y-2">
        <h3 className="font-medium">{def.title}</h3>
        <div className="flex gap-2">
          {date ? (
            <>
              <DateButton label="From" value={lo} open={openCalendar === loKey} onClick={() => setOpenCalendar(openCalendar === loKey ? null : loKey)} />
              <DateButton label="To" value={hi} open={openCalendar === hiKey} onClick={() => setOpenCalendar(openCalendar === hiKey ? null : hiKey)} />
            </>
          ) : (
            <>
              <PercentInput title={def.title} label="Min" value={lo} onChange={(v) => setBounds([v, hi])} />
              <PercentInput title={def.title} label="Max" value={hi} onChange={(v) => setBounds([lo, v])} />
            </>
          )}
        </div>
        {calendarOpen && (
          <div className="mx-auto w-fit max-w-full rounded-lg border">
            <Calendar
              key={openCalendar}
              mode="single"
              captionLayout="dropdown"
              weekStartsOn={1}
              startMonth={new Date(1990, 0)}
              endMonth={new Date(new Date().getFullYear() + 40, 11)}
              defaultMonth={selected}
              selected={selected}
              className="max-w-full rounded-lg"
              onSelect={(day) => {
                if (day) setBounds(openCalendar === loKey ? [toISODate(day), hi] : [lo, toISODate(day)]);
                setOpenCalendar(null);
              }}
            />
            <div className="border-t border-border/80 p-1.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 w-full text-xs font-medium text-primary hover:bg-primary/10 hover:text-primary"
                onClick={() => {
                  const today = toISODate(new Date());
                  setBounds(openCalendar === loKey ? [today, hi] : [lo, today]);
                  setOpenCalendar(null);
                }}
              >
                Today
              </Button>
            </div>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={!lo && !hi && committed.every((v) => !v)} onClick={() => commit("", "")}>Clear</Button>
          <Button type="button" size="sm" disabled={inverted || invalidNumber} onClick={() => commit(lo, hi)}>Apply</Button>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-4">
        {defs.map((def) => {
          if (def.kind !== "facet") return renderRange(def);
          const selected = filters.params[def.key] ?? [];
          return (
            <MobileFacet
              key={def.key}
              title={def.title}
              options={facetOptions(def, facets[def.key] ?? [], selected)}
              selected={selected}
              onChange={(next) => onFilters({ params: { [def.key]: next } })}
            />
          );
        })}
      </div>
      <SheetFooter className="sticky bottom-0 shrink-0 flex-row justify-end border-t bg-popover pb-[max(1rem,env(safe-area-inset-bottom))]">
        {(hasFilters || dirty || openCalendar !== null) && (
          <Button type="button" variant="outline" onClick={onReset}>Reset</Button>
        )}
        <SheetClose render={<Button type="button" />}>Done</SheetClose>
      </SheetFooter>
    </>
  );
}

export function MobileFiltersSheet({ resetNonce, ...props }: SheetProps & { resetNonce: number }) {
  return (
    <SheetContent side="bottom" className="flex max-h-[85dvh] flex-col rounded-t-2xl">
      <SheetHeader className="shrink-0">
        <SheetTitle>Filters</SheetTitle>
      </SheetHeader>
      <FilterBody key={resetNonce} {...props} />
    </SheetContent>
  );
}
