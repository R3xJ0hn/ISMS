"use client";

import type { ReactNode } from "react";
import { FileSpreadsheet, LoaderCircle, X, type LucideIcon } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { portalTheme } from "@/lib/portal/theme";

export function ClassUploadDialog({ icon: Icon, title, description, busy, disabled, action, onAction, children }: {
  icon: LucideIcon;
  title: string;
  description: string;
  busy: boolean;
  disabled?: boolean;
  action: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/40" />
      <Dialog.Content style={portalTheme} className="fixed left-1/2 top-1/2 z-50 flex max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-background text-foreground shadow-xl">
        <header className="flex items-start gap-3 border-b p-5">
          <span className="rounded-xl bg-violet-50 p-2.5 text-violet-700"><Icon size={19} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <Dialog.Title className="font-semibold">{title}</Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted-foreground">{description}</Dialog.Description>
          </div>
          <Dialog.Close asChild><Button type="button" size="icon-sm" variant="ghost" disabled={busy} aria-label="Close"><X /></Button></Dialog.Close>
        </header>
        <div className="min-h-0 space-y-4 overflow-y-auto p-5 text-sm" aria-busy={busy}>{children}</div>
        <footer className="flex flex-wrap justify-end gap-2 border-t p-4">
          <Dialog.Close asChild><Button type="button" variant="outline" disabled={busy}>Cancel</Button></Dialog.Close>
          <Button type="button" className="bg-violet-700 text-white hover:bg-violet-800" disabled={busy || disabled} onClick={onAction}>
            {busy ? <><LoaderCircle className="animate-spin" />Checking…</> : action}
          </Button>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export function WorkbookInput({ disabled, allowCsv, onFile }: {
  disabled?: boolean;
  allowCsv?: boolean;
  onFile: (file?: File) => void;
}) {
  return (
    <label className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-violet-300 bg-violet-50/40 p-4">
      <FileSpreadsheet className="text-violet-700" aria-hidden="true" />
      {allowCsv ? "Excel or CSV" : "Excel (.xlsx or .xls)"} · Up to 5 MB
      <input className="block w-full min-w-0 cursor-pointer text-xs file:mr-3 file:rounded-md file:bg-violet-100 file:px-3 file:py-2 file:font-medium file:text-violet-900"
        type="file" accept={allowCsv ? ".xlsx,.xls,.csv" : ".xlsx,.xls"} disabled={disabled} onChange={e => onFile(e.target.files?.[0])} />
    </label>
  );
}

export function ValidationCounts({ items }: { items: [string, number][] }) {
  return (
    <div role="status" className="grid grid-cols-3 gap-2">
      {items.map(([label, count]) => (
        <div key={label} className="flex flex-col justify-between rounded-lg bg-muted p-2 text-xs sm:p-3">
          {label}<strong className="mt-1 block text-lg tabular-nums">{count}</strong>
        </div>
      ))}
    </div>
  );
}
