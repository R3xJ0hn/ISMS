"use client";

import { Dialog } from "radix-ui";
import { useState } from "react";
import { Archive, Download, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { usePortalToast } from "@/components/portal/toasts";
import type { ArchiveResult } from "@/lib/classes/grade-archive";
import type { ClassStatus } from "@/lib/generated/prisma/enums";
import { archiveGradesAction } from "./actions";
import { rosterHeaders } from "@/lib/classes/roster-import";
import { ClassUploadDialog, ValidationCounts, WorkbookInput } from "./class-upload-dialog";

export type ArchiveTarget = {
  id: string; classCode: string; status: ClassStatus; archiveVersion?: number;
  canManage?: boolean; spreadsheetLinked?: boolean;
};
type Template = { periods: string[]; students: { studentNumber: string | null; lastName: string; firstName: string; middleName: string | null; values: string[] }[] };
type Source = "excel" | "googleSheets" | "reopen";

export function ArchiveDialog({ record, initial, close, template }: {
  record: ArchiveTarget; initial: Source; close: () => void; template?: Template;
}) {
  const [source, setSource] = useState(initial);
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<ArchiveResult>();
  const [busy, setBusy] = useState(false);
  const [confirmedWarnings, setConfirmedWarnings] = useState<Set<number>>(() => new Set());
  const [reason, setReason] = useState("");
  const notify = usePortalToast();
  const router = useRouter();
  const review = result?.review;
  const criticalCount = review?.warnings.filter(issue => issue.severity === "critical").length ?? 0;
  const reopening = source === "reopen";
  const excel = source === "excel";
  const confirm = review && !review.errors.length;
  const correction = Boolean(record.archiveVersion);
  const unchanged = confirm && correction && !review.changes.length;
  const pendingWarnings = confirm && confirmedWarnings.size < review.warnings.length;
  function reset() { setResult(undefined); setConfirmedWarnings(new Set()); }

  function toggleWarning(index: number, checked: boolean) {
    setConfirmedWarnings(previous => {
      const next = new Set(previous);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  async function download() {
    if (!template) return;
    try {
      const xlsx = await import("xlsx");
      const book = xlsx.utils.book_new();
      const sheet = xlsx.utils.aoa_to_sheet([
        [...Object.values(rosterHeaders), ...template.periods, "Average", "Equivalent", "Notes"],
        ...template.students.map(s => [s.studentNumber ?? "", s.lastName, s.firstName, s.middleName ?? "", ...s.values]),
      ]);
      sheet["!cols"] = [{ wch: 21 }, { wch: 26 }, { wch: 26 }, { wch: 22 }, ...template.periods.map(() => ({ wch: 18 })), { wch: 14 }, { wch: 15 }, { wch: 40 }];
      xlsx.utils.book_append_sheet(book, sheet, "Grades");
      xlsx.writeFile(book, record.classCode + "-grade-template.xlsx");
    } catch { notify("Unable to download the grade template.", "error"); }
  }

  async function submit() {
    if (busy || pendingWarnings) return;
    const data = new FormData();
    data.set("classId", record.id);
    data.set("expectedStatus", record.status);
    data.set("expectedVersion", String(record.archiveVersion ?? 0));
    data.set("source", source);
    if (reopening) data.set("reason", reason);
    if (excel && file) data.set("file", file);
    if (confirm) {
      data.set("fingerprint", review.fingerprint);
      for (const index of confirmedWarnings) data.append("confirmedWarning", String(index));
    }
    setBusy(true);
    try {
      const response = await archiveGradesAction(data);
      if (response.success) {
        notify(response.message, "success");
        close();
        router.refresh();
      } else {
        setResult(response);
        setConfirmedWarnings(new Set());
      }
    } catch {
      setResult({ success: false, message: "Unable to verify the archive. Refresh the class before trying again." });
    } finally { setBusy(false); }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) close(); }}>
    <ClassUploadDialog
      icon={Archive}
      title={reopening ? "Reopen for grade correction" : "Review and archive grades"}
      description={record.classCode + " · " + (record.archiveVersion ? "Version " + record.archiveVersion + " is official" : "No official grades saved")}
      busy={busy}
      disabled={pendingWarnings || (reopening ? Boolean(record.archiveVersion && !reason.trim()) : excel && !file)}
      action={reopening ? "Reopen class" : unchanged ? "Re-lock and keep v" + review.version : confirm ? "Lock and archive v" + review.version : "Validate grades"}
      onAction={submit}
    >
      {reopening ? <>
        {record.archiveVersion ? <>
        <p>The class returns to grade finalization. Students keep their last published grades until you approve a new version.</p>
        <label className="block font-medium">Reason for reopening
          <textarea className="mt-2 block w-full rounded-lg border p-3 font-normal" rows={3} maxLength={500} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} />
        </label>
        </> : <p>This class has no published grades. Reopening lets you update enrollment before the first archive. A connected sheet will provide live grades again.</p>}
      </> : <>
        {record.canManage && record.spreadsheetLinked && (record.status === "locked" || Boolean(record.archiveVersion)) && <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(["googleSheets","excel"] as const).map(key => <Button key={key} disabled={busy} variant={source === key ? "outline" : "ghost"} size="sm"
            aria-pressed={source === key} onClick={() => { if (source !== key) { reset(); setFile(undefined); setSource(key); } }}>{key === "excel" ? "Excel upload" : "Google Sheets"}</Button>)}
        </div>}
        {excel ? <>
          <p className="leading-6">Include <strong>Student Number</strong>, <strong>Last Name</strong>, <strong>First Name</strong> and <strong>Equivalent</strong>. Middle Name is optional. Older files with a combined Student Name (Last, First) are also accepted. Keep student numbers as text. Period grades, Average and Notes are optional. Use INC for incomplete results.</p>
          {correction && <p className="text-xs text-muted-foreground">Use the complete roster. Omitted optional columns keep saved values. Blank cells in included columns clear them.</p>}
          {template ? <Button size="sm" variant="outline" onClick={download}><Download />Download class template</Button> :
            <p className="text-xs text-muted-foreground">A prefilled template is available from the class details.</p>}
          <WorkbookInput allowCsv disabled={busy} onFile={next => { reset(); setFile(next); }} />
        </> : <p>Read the connected sheet and match the grade report to the enrolled students by student number.</p>}
        <p className="text-xs leading-5 text-muted-foreground">Locking saves the official grades and overall notes. Activities and individual scores are excluded. Later spreadsheet edits will not change published records.</p>
      </>}
      {result && <p role="status" className={confirm ? "font-semibold" : "font-medium text-red-700"}>{result.message}</p>}
      {review && <>
        <ValidationCounts items={[["Enrolled", review.count], ["Matched", review.grades.length], ["Issues", review.errors.length + criticalCount]]} />
        {review.errors.length > 0 && <ul className="space-y-1 rounded-lg bg-red-50 p-3 text-xs leading-5 text-red-900">{review.errors.map((issue,i) => <li key={i}>{issue}</li>)}</ul>}
        {review.warnings.length > 0 && (
          <fieldset disabled={busy} className="min-w-0 overflow-hidden rounded-lg border text-xs leading-5">
            <legend className="sr-only">Grade review</legend>
            <div className="flex flex-wrap items-center justify-between gap-1 px-3 py-2 font-medium">
              <span>{confirm ? "Review and confirm each item" : "Items to review"}</span>
              {confirm && <span aria-live="polite" className="tabular-nums">{confirmedWarnings.size} of {review.warnings.length} confirmed</span>}
            </div>
            {review.warnings.map(({ severity, message }, index) => {
              const critical = severity === "critical";
              const content = <span className="wrap-anywhere">{critical && <strong>Critical · </strong>}{message}</span>;
              return (
                <div key={index} className={critical
                  ? "border-t border-red-200 bg-red-50 px-3 text-red-800 accent-red-700"
                  : "border-t border-amber-200 bg-amber-50 px-3 text-amber-950 accent-amber-800"}>
                  {confirm ? (
                    <label className="flex cursor-pointer items-start gap-2.5 py-3">
                      <input type="checkbox" checked={confirmedWarnings.has(index)}
                        onChange={e => toggleWarning(index, e.target.checked)}
                        className="mt-0.5 size-4 shrink-0" />
                      {content}
                    </label>
                  ) : <p className="py-2">{content}</p>}
                </div>
              );
            })}
          </fieldset>
        )}
        {confirm && correction ? <CorrectionPreview review={review} /> : <GradeTable review={review} />}
      </>}
    </ClassUploadDialog>
  </Dialog.Root>;
}

type Review = NonNullable<ArchiveResult["review"]>;

function GradeTable({ review }: { review: Review }) {
  return (
    <div className="max-h-64 overflow-auto rounded-lg border">
      <table className="w-full whitespace-nowrap text-left text-xs tabular-nums">
        <thead className="sticky top-0 bg-slate-100"><tr>{[...Object.values(rosterHeaders),"Equivalent",...review.periods,"Average","Notes"].map((h,i) => <th className="p-2" key={i}>{h}</th>)}</tr></thead>
        <tbody>{review.grades.map((g,i) => <tr key={i} className="border-t">{[
          g.studentNumber,g.lastName,g.firstName,g.middleName,g.remarks,...Object.values(g.periodGrades),g.average,g.note].map((v,j) =>
          <td key={j} className={j === 4 ? "p-2 font-semibold text-violet-800" : "p-2"}>{v ?? "—"}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function CorrectionPreview({ review }: { review: Review }) {
  const changes = new Map<string, Review["changes"]>();
  for (const change of review.changes) {
    const fields = changes.get(change.studentId) ?? [];
    fields.push(change);
    changes.set(change.studentId, fields);
  }
  return (
    <section className="space-y-3 text-xs">
      <p className="font-medium text-violet-800">
        {changes.size} {changes.size === 1 ? "student" : "students"} changed · {review.count - changes.size} unchanged
      </p>
      {changes.size > 0 && (
        <div className="max-h-72 overflow-auto rounded-lg border">
          <table className="w-full table-fixed text-left tabular-nums">
            <thead className="sticky top-0 bg-slate-100">
              <tr><th className="p-2">Field</th><th className="p-2">Official</th><th className="p-2">Proposed</th></tr>
            </thead>
            {review.grades.map(student => {
              const fields = changes.get(student.studentId);
              if (!fields) return null;
              return (
                <tbody key={student.studentId} className="wrap-anywhere">
                  <tr><th colSpan={3} scope="rowgroup" className="border-y bg-violet-50 p-2 font-semibold text-violet-900">
                    {student.studentNumber} · {student.studentName}
                  </th></tr>
                  {fields.map(({ field, before, after }, index) => (
                    <tr key={index} className="border-t align-top">
                      <th scope="row" className="p-2 font-medium">{field}</th>
                      <td className="p-2 whitespace-pre-wrap text-muted-foreground">{before ?? "Blank"}</td>
                      <td className="p-2 font-semibold whitespace-pre-wrap text-violet-800">{after ?? <span className="text-red-700">Clear value</span>}</td>
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
      <details>
        <summary className="cursor-pointer font-medium text-muted-foreground">View full roster ({review.count})</summary>
        <div className="mt-2"><GradeTable review={review} /></div>
      </details>
    </section>
  );
}

export function ArchiveControls({ record, template }: { record: ArchiveTarget; template: Template }) {
  const [source, setSource] = useState<Source>();
  const locked = record.status === "locked";
  if (locked && record.archiveVersion || !record.canManage && !locked) return null;
  return <>
    {(!record.spreadsheetLinked || locked || Boolean(record.archiveVersion)) &&
      <Button size="sm" variant="outline" onClick={() => setSource("excel")}><Upload />Upload grades</Button>}
    {record.canManage && record.spreadsheetLinked && <Button size="sm" variant="outline" onClick={() => setSource("googleSheets")}><Archive />Archive sheet</Button>}
    {source && <ArchiveDialog initial={source} record={record} template={template} close={() => setSource(undefined)} />}
  </>;
}
