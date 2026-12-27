"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import { ChevronDown, LoaderCircle } from "lucide-react";
import { usePortalToast } from "@/components/portal/toasts";
import { classStatusOptions, getClassStatusOption } from "@/lib/classes/presentation";
import type { ClassStatus } from "@/lib/generated/prisma/enums";
import { updateClassStatusAction } from "./actions";

import { ArchiveDialog, type ArchiveTarget as StatusRecord } from "./grade-archive-dialog";

function ClassStatusSelect({ record, saving, onChange }: {
  record: StatusRecord;
  saving: boolean;
  onChange: (record: StatusRecord, status: ClassStatus) => void;
}) {
  const option = getClassStatusOption(record.status) ?? classStatusOptions[0];
  if (record.canManage === false) return <span className={`rounded-lg border px-2 py-1 text-xs ${option.badgeClassName}`}>{option.label}</span>;
  const Icon = saving ? LoaderCircle : ChevronDown;
  return <div className="relative w-fit max-w-full" aria-busy={saving}>
    <select aria-label={`Status for ${record.classCode}`} value={record.status} disabled={saving}
      onChange={(event) => {
        const selected = getClassStatusOption(event.target.value);
        if (selected) onChange(record, selected.value);
      }}
      className={`h-8 w-full min-w-0 appearance-none rounded-lg border pl-2.5 pr-6 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-70 ${option.badgeClassName}`}>
      {classStatusOptions.filter(s => s.value !== "ongoing" || (record.status !== "locked" && !record.archiveVersion)).map((status) => <option key={status.value} value={status.value} className="bg-background text-foreground">{status.label}</option>)}
    </select>
    <Icon className={`pointer-events-none absolute right-2 top-1/2 size-3 -translate-y-1/2 ${saving ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
    {saving && <span className="sr-only" role="status">Saving status for {record.classCode}…</span>}
  </div>;
}

export function useClassStatuses<T extends StatusRecord>(classes: T[]) {
  const notify = usePortalToast();
  const [target, setTarget] = useState<StatusRecord>();
  const [records, updateStatus] = useOptimistic(classes, (current, update: { id: string; status: ClassStatus }) => current.map((record) => record.id === update.id ? { ...record, status: update.status } : record));
  const savingIds = useRef(new Set<string>());
  const [saving, setSaving] = useState<Set<string>>(() => new Set());

  function changeStatus(record: StatusRecord, status: ClassStatus) {
    if (record.status === status || savingIds.current.has(record.id)) return;
    if (record.canManage === false) return;
    if (record.status === "locked" || status === "locked") { setTarget(record); return; }
    savingIds.current.add(record.id);
    setSaving(new Set(savingIds.current));
    startTransition(async () => {
      updateStatus({ id: record.id, status });
      const data = new FormData();
      data.set("classId", record.id);
      data.set("status", status);
      data.set("expectedStatus", record.status);
      try {
        const result = await updateClassStatusAction(data);
        notify(result.success ? `${record.classCode} is now ${getClassStatusOption(result.status ?? status)?.label ?? status}.` : result.message, result.success ? "success" : "error");
      } catch {
        notify("Unable to update the class status. Please try again.", "error");
      } finally {
        savingIds.current.delete(record.id);
        setSaving(new Set(savingIds.current));
      }
    });
  }

  const renderStatus = (record: StatusRecord) => <ClassStatusSelect record={record} saving={saving.has(record.id)} onChange={changeStatus} />;

  const archiveDialog = target && <ArchiveDialog record={target} initial={target.status === "locked" ? "reopen" : target.spreadsheetLinked ? "googleSheets" : "excel"} close={() => setTarget(undefined)} />;
  return { records, renderStatus, archiveDialog };
}

export function ClassStatusEditor({ record }: { record: StatusRecord }) {
  const { records, renderStatus, archiveDialog } = useClassStatuses([record]);
  return <>{renderStatus(records[0])}{archiveDialog}</>;
}
