"use client";

import { useId } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function SearchField({ label, placeholder, value, onChange, clearLabel = "Clear search", inputClassName }: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  clearLabel?: string;
  inputClassName?: string;
}) {
  const id = useId();
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input id={id} role="searchbox" value={value} placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)} className={cn("pl-9 pr-10", inputClassName)} />
      {value && (
        <Button type="button" variant="ghost" size="icon-sm" aria-label={clearLabel}
          className="absolute right-1 top-1/2 -translate-y-1/2" onClick={() => onChange("")}>
          <X aria-hidden="true" className="size-4" />
        </Button>
      )}
    </div>
  );
}
