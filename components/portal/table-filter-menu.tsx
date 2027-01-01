"use client";

import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type TableFilterControl<T> = {
  name: keyof T & string;
  label: string;
  all: string;
  options: readonly { value: string; label: string }[];
};

export function TableFilterMenu<T extends Record<string, string>>({ title, controls, filters, emptyFilters, onChange }: {
  title: string;
  controls: TableFilterControl<T>[];
  filters: T;
  emptyFilters: T;
  onChange: (filters: T) => void;
}) {
  const selections = controls.flatMap(({ name, options }) => {
    const selected = options.find((option) => option.value === filters[name]);
    return selected ? [selected.label] : [];
  });

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button type="button" variant="outline" className={cn(
          "h-9 gap-1.5 rounded-lg border-slate-200 text-slate-700 hover:bg-slate-50 has-[>svg]:px-2.5",
          selections.length > 0 && "border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100",
        )}>
          <SlidersHorizontal aria-hidden="true" className="size-3.5" />
          <span className={selections.length ? "sr-only @xs:not-sr-only" : undefined}>Filters</span>
          {selections.length > 0 && <span className="rounded bg-violet-700 px-1.5 text-xs font-semibold text-white">{selections.length}</span>}
          <ChevronDown aria-hidden="true" className="hidden size-3.5 text-slate-400 @md:block" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={title}
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 max-h-[var(--radix-popover-content-available-height)] w-[min(28rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl shadow-slate-900/10"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <h2 className="text-sm font-semibold">{title}</h2>
            <Popover.Close asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Close filters"><X aria-hidden="true" /></Button>
            </Popover.Close>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 p-3 sm:p-4">
            {controls.map(({ name, label, all, options }) => (
              <label key={name} className="grid min-w-0 gap-1.5 text-xs font-medium text-slate-600">
                {label}
                <span className="relative min-w-0">
                  <select
                    aria-label={`Filter by ${label.toLowerCase()}`}
                    value={filters[name]}
                    onChange={(event) => onChange({ ...filters, [name]: event.target.value })}
                    className={cn(
                      "h-10 w-full appearance-none truncate rounded-lg border border-slate-200 bg-white pl-2 pr-6 text-xs text-slate-700 outline-none hover:border-violet-300 focus-visible:ring-2 focus-visible:ring-violet-400 sm:pl-3 sm:pr-8 sm:text-sm",
                      filters[name] && "border-violet-200 bg-violet-50 text-violet-900",
                    )}
                  >
                    <option value="">{all}</option>
                    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                  <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-500" />
                </span>
              </label>
            ))}
          </div>
          <div className="sticky bottom-0 flex items-center justify-between border-t border-slate-100 bg-white px-4 py-3">
            <Button type="button" variant="ghost" size="sm" disabled={!selections.length} onClick={() => onChange(emptyFilters)}>Reset filters</Button>
            <Popover.Close asChild>
              <Button type="button" size="sm" className="bg-violet-700 text-white hover:bg-violet-800">Done</Button>
            </Popover.Close>
          </div>
        </Popover.Content>
      </Popover.Portal>
      {selections.length > 0 && (
        <span className="hidden min-w-0 truncate text-xs text-slate-600 @4xl:block" title={selections.join(" · ")}>
          {selections.join(" · ")}
        </span>
      )}
    </Popover.Root>
  );
}
