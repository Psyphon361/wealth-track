"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { ReactTable } from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatDate } from "@/lib/format";
import type { FacetValue, HoldingRow, SortDir } from "@/lib/types";
import { cn } from "@/lib/utils";
import { FacetedFilter } from "./faceted-filter";
import type { gridFeatures } from "./features";
import { facetOptions, MobileFiltersSheet } from "./mobile-filters-sheet";
import { DateRangeFilter, PercentRangeFilter } from "./range-filters";
import type { FilterDef, GridConfig } from "./types";
import type { FilterPatch, HoldingsFilters } from "./use-holdings-query";

/** Free-text facets get a search box beyond this many options. */
const SEARCHABLE_OVER = 6;

export function countActiveFilters(
  defs: FilterDef[],
  params: Record<string, string[]>,
): number {
  const has = (key: string) => (params[key]?.length ?? 0) > 0;
  return defs.filter((def) => {
    if (def.kind === "facet") return has(def.key);
    if (def.kind === "range") return has(def.minKey) || has(def.maxKey);
    return has(def.fromKey) || has(def.toKey);
  }).length;
}

const SEARCH_DEBOUNCE_MS = 300;

export function SearchInput({
  value,
  placeholder,
  mobilePlaceholder = "Search…",
  label,
  onSearch,
  className = "w-full sm:w-64",
}: {
  value: string;
  placeholder: string;
  mobilePlaceholder?: string;
  label: string;
  onSearch: (q: string) => void;
  className?: string;
}) {
  const mobile = useIsMobile();
  const [text, setText] = useState(value);
  // Last value we pushed to the URL; used to tell our own echo from back/forward.
  const [sent, setSent] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (value !== sent) {
      setText(value);
      setSent(value);
    }
  }

  useEffect(() => {
    if (text.trim() === sent.trim()) return;
    const t = setTimeout(() => {
      setSent(text);
      onSearch(text);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [text, sent, onSearch]);

  return (
    <div className={cn("relative", className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={mobile ? mobilePlaceholder : placeholder}
        aria-label={label}
        className="h-8 pl-8"
      />
    </div>
  );
}

function ActiveFilterChips({ defs, params, onFilters, onReset }: {
  defs: FilterDef[];
  params: HoldingsFilters["params"];
  onFilters: (patch: FilterPatch) => void;
  onReset: () => void;
}) {
  const chips = defs.flatMap((def) => {
    if (def.kind === "facet") {
      const selected = params[def.key] ?? [];
      return selected.map((value) => ({
        key: JSON.stringify([def.key, value]),
        label: def.labels?.[value] ?? value,
        remove: () => onFilters({ params: { [def.key]: selected.filter((v) => v !== value) } }),
      }));
    }
    const [loKey, hiKey] = def.kind === "range" ? [def.minKey, def.maxKey] : [def.fromKey, def.toKey];
    const lo = params[loKey]?.[0];
    const hi = params[hiKey]?.[0];
    if (!lo && !hi) return [];
    const format = (value: string) => def.kind === "range" ? `${value}%` : formatDate(value);
    const summary = lo && hi ? `${format(lo)} – ${format(hi)}` : lo ? `≥ ${format(lo)}` : `≤ ${format(hi!)}`;
    return [{
      key: loKey,
      label: `${def.title}: ${summary}`,
      remove: () => onFilters({ params: { [loKey]: [], [hiKey]: [] } }),
    }];
  });

  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 md:hidden">
      {chips.map(({ key, label, remove }) => (
        <Button
          type="button"
          key={key}
          size="sm"
          variant="secondary"
          aria-label={`Remove ${label}`}
          onClick={remove}
          className="h-auto min-h-7 max-w-full rounded-full py-1 text-left whitespace-normal wrap-anywhere"
        >
          <span className="min-w-0">{label}</span>
          <X aria-hidden />
        </Button>
      ))}
      <Button type="button" size="sm" variant="ghost" onClick={onReset}>Clear all</Button>
    </div>
  );
}

export function Toolbar<TRow extends HoldingRow>({
  config,
  table,
  filters,
  facets,
  hasFilters,
  onFilters,
  onReset,
  onSort,
  closedTab,
}: {
  config: GridConfig<TRow>;
  table: ReactTable<typeof gridFeatures, TRow>;
  filters: HoldingsFilters;
  facets: Record<string, FacetValue[]>;
  hasFilters: boolean;
  onFilters: (patch: FilterPatch) => void;
  onReset: () => void;
  onSort: (sort: string, dir: SortDir) => void;
  closedTab: boolean;
}) {
  const [resetNonce, setResetNonce] = useState(0);
  const reset = () => {
    setResetNonce((nonce) => nonce + 1);
    onReset();
  };

  function renderFilter(def: FilterDef) {
    if (def.kind === "facet") {
      const selected = filters.params[def.key] ?? [];
      const options = facetOptions(def, facets[def.key] ?? [], selected);
      return (
        <FacetedFilter
          key={def.key}
          title={def.title}
          options={options}
          selected={selected}
          searchable={!def.labels && options.length > SEARCHABLE_OVER}
          onChange={(next) => onFilters({ params: { [def.key]: next } })}
        />
      );
    }
    if (def.kind === "range") {
      return (
        <PercentRangeFilter
          key={def.minKey}
          title={def.title}
          min={filters.params[def.minKey]?.[0] ?? ""}
          max={filters.params[def.maxKey]?.[0] ?? ""}
          onChange={(min, max) =>
            onFilters({
              params: {
                [def.minKey]: min ? [min] : [],
                [def.maxKey]: max ? [max] : [],
              },
            })
          }
        />
      );
    }
    return (
      <DateRangeFilter
        key={def.fromKey}
        title={def.title}
        from={filters.params[def.fromKey]?.[0] ?? ""}
        to={filters.params[def.toKey]?.[0] ?? ""}
        onChange={(from, to) =>
          onFilters({
            params: {
              [def.fromKey]: from ? [from] : [],
              [def.toKey]: to ? [to] : [],
            },
          })
        }
      />
    );
  }

  const activeFilterCount = countActiveFilters(config.filters, filters.params);
  const sortLabels: Record<string, string> = closedTab
    ? {
        ...config.columnLabels,
        closed_on: "Closed On",
        received: "Received",
        realised_gain: "Realised Gain",
      }
    : config.columnLabels;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <SearchInput
        className="min-w-0 flex-1 md:w-64 md:flex-none"
        value={filters.q}
        placeholder={config.searchPlaceholder}
        label={`Search ${config.noun}`}
        onSearch={(q) => onFilters({ q })}
      />
      <div className="hidden md:contents">
        {config.filters.map(renderFilter)}
        {hasFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-[12.5px]"
            onClick={reset}
          >
            <X aria-hidden />
            Reset
          </Button>
        ) : null}
        <div className="ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-[12.5px]"
                />
              }
            >
              <Columns3 aria-hidden />
              Columns
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    onCheckedChange={(v) => c.toggleVisibility(v)}
                  >
                    {config.columnLabels[c.id] ?? c.id}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 md:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                aria-label="Sort holdings"
              />
            }
          >
            <ArrowUpDown aria-hidden />
            Sort
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {table.getAllLeafColumns().filter((c) => c.getCanSort()).map((c) => {
              const active = filters.sort === c.id;
              return (
                <DropdownMenuItem
                  key={c.id}
                  onClick={() => onSort(c.id, active && filters.dir === "asc" ? "desc" : "asc")}
                >
                  {sortLabels[c.id] ?? c.id}
                  {active ? (
                    filters.dir === "asc" ? (
                      <ArrowUp className="ml-auto" aria-label="Ascending" />
                    ) : (
                      <ArrowDown className="ml-auto" aria-label="Descending" />
                    )
                  ) : null}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
        {config.filters.length > 0 ? (
          <Sheet>
            <SheetTrigger
              render={<Button type="button" variant="outline" size="sm" className="h-8" />}
            >
              <SlidersHorizontal aria-hidden />
              Filters
              {activeFilterCount > 0 ? (
                <span className="rounded-full bg-muted px-1.5 text-xs">{activeFilterCount}</span>
              ) : null}
            </SheetTrigger>
            <MobileFiltersSheet
              defs={config.filters}
              filters={filters}
              facets={facets}
              hasFilters={hasFilters}
              onFilters={onFilters}
              onReset={reset}
              resetNonce={resetNonce}
            />
          </Sheet>
        ) : null}
      </div>
      {activeFilterCount > 0 && (
        <ActiveFilterChips defs={config.filters} params={filters.params} onFilters={onFilters} onReset={reset} />
      )}
    </div>
  );
}
