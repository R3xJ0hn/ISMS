"use client";

import { useRef, useState } from "react";
import { BookOpen, Pencil, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";

import { useClassroomTheme } from "@/components/classroom/classroom-theme";
import { cn } from "@/lib/utils";
import { SpreadsheetLinkForm, SpreadsheetRemoveForm } from "./spreadsheet-link-form";

export function SpreadsheetConnectionCard({ classId, classCode, classVersion }: { classId: string; classCode: string; classVersion: string | null }) {
  const theme = useClassroomTheme();
  const linked = Boolean(classVersion);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dialogClassVersion, setDialogClassVersion] = useState(classVersion);
  const [removing, setRemoving] = useState(false);
  const [removalAttempt, setRemovalAttempt] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const ActionIcon = linked ? Pencil : Plus;
  const actionLabel = linked ? "Edit Google Sheets link" : "Add Google Sheets link";
  const statusColor = linked ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300";
  const dialogLinked = Boolean(dialogClassVersion);

  function changeOpen(nextOpen: boolean) {
    if (busy) return;
    if (nextOpen) setDialogClassVersion(classVersion);
    setOpen(nextOpen);
    if (!nextOpen) setRemoving(false);
  }

  function showRemoval() {
    if (busy || !dialogLinked) return;
    setRemovalAttempt((attempt) => attempt + 1);
    setRemoving(true);
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <section className="flex min-w-0 items-center gap-4 rounded-2xl border border-border bg-card p-5" aria-label="Class spreadsheet connection">
        <div className={cn("flex size-11 shrink-0 items-center justify-center rounded-xl", statusColor, linked ? "bg-emerald-500/10" : "bg-red-500/10")}><BookOpen aria-hidden="true" className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <h2 className={cn("font-semibold", statusColor)}>{linked ? "Spreadsheet connected" : "Spreadsheet not connected"}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{linked ? "View student records in the Grades tab." : "Add a Google Sheets link to load grades."}</p>
        </div>
        <Dialog.Trigger asChild>
          <Button ref={triggerRef} type="button" variant="ghost" size="icon" aria-label={actionLabel} title={actionLabel} disabled={busy} className={cn("shrink-0 rounded-full", statusColor, linked ? "hover:bg-emerald-500/10 hover:text-emerald-800 dark:hover:text-emerald-200" : "hover:bg-red-500/10 hover:text-red-800 dark:hover:text-red-200")}><ActionIcon aria-hidden="true" className="size-5" /></Button>
        </Dialog.Trigger>
      </section>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          onEscapeKeyDown={(event) => { if (busy) event.preventDefault(); }}
          onInteractOutside={(event) => { if (busy) event.preventDefault(); }}
          onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus(); }}
          className={cn(theme, "fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-popover p-5 text-popover-foreground shadow-xl outline-none sm:p-6")}>
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-semibold">{removing ? "Remove Google Sheets link" : actionLabel}</Dialog.Title>
              <Dialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">{removing ? `Confirm that you want to disconnect the spreadsheet from ${classCode}.` : linked ? "Update the spreadsheet used for this class's student records and grade summary." : "Connect this class to its student records and grade summary."}</Dialog.Description>
            </div>
            <Dialog.Close asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="Close spreadsheet dialog" disabled={busy} className="shrink-0"><X aria-hidden="true" /></Button></Dialog.Close>
          </div>
          <div className="relative overflow-hidden">
            <div inert={removing} aria-hidden={removing} className={cn("min-w-0 transition-transform duration-300 ease-in-out motion-reduce:transition-none", removing ? "absolute inset-x-0 top-0 -translate-x-full" : "relative translate-x-0")}>
              <SpreadsheetLinkForm classId={classId} classVersion={dialogClassVersion} active={!removing}
                onCancel={() => changeOpen(false)} onRemove={dialogLinked ? showRemoval : undefined} onPendingChange={setBusy} />
            </div>
            {dialogLinked && dialogClassVersion && <div inert={!removing} aria-hidden={!removing} className={cn("min-w-0 transition-transform duration-300 ease-in-out motion-reduce:transition-none", removing ? "relative translate-x-0" : "absolute inset-x-0 top-0 translate-x-full")}>
              <SpreadsheetRemoveForm key={removalAttempt} classId={classId} classCode={classCode} classVersion={dialogClassVersion} active={removing}
                onCancel={() => { if (!busy) setRemoving(false); }} onPendingChange={setBusy} />
            </div>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
