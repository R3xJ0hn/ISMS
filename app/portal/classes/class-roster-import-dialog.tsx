"use client";

import { useState } from "react";
import { Download, Upload, Users } from "lucide-react";
import { Dialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { ClassUploadDialog, ValidationCounts, WorkbookInput } from "./class-upload-dialog";
import { usePortalToast } from "@/components/portal/toasts";

import {
  classRosterImportMaxRows,
  parseClassRosterWorkbook,
  rosterHeaders,
  type ClassRosterImportRow,
  type ClassRosterStudent,
} from "@/lib/classes/roster-import";

export function ClassRosterImportDialog({ students, selectedIds, disabled, onApply }: {
  students: readonly ClassRosterStudent[];
  selectedIds: readonly string[];
  disabled?: boolean;
  onApply: (studentIds: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<ClassRosterImportRow[] | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const notify = usePortalToast();
  const selected = new Set(selectedIds);
  const matched = rows?.filter((row) => row.studentId !== null) ?? [];
  const additions = [...new Set(matched.map((row) => row.studentId!))].filter((id) => !selected.has(id));
  const unresolved = (rows?.length ?? 0) - matched.length;
  const tooMany = new Set([...selectedIds, ...additions]).size > classRosterImportMaxRows;

  function chooseFile(next?: File) {
    setFile(next);
    setRows(null);
    setError("");
  }

  function changeOpen(next: boolean) {
    if (reading) return;
    chooseFile();
    setOpen(next);
  }

  async function downloadTemplate() {
    try {
      const xlsx = await import("xlsx");
      const book = xlsx.utils.book_new();
      const sheet = xlsx.utils.aoa_to_sheet([Object.values(rosterHeaders)]);
      sheet["!cols"] = [{ wch: 21 }, { wch: 26 }, { wch: 26 }, { wch: 22 }];
      xlsx.utils.book_append_sheet(book, sheet, "Class students");
      xlsx.writeFile(book, "class-roster-template.xlsx");
    } catch { notify("Unable to download the roster template.", "error"); }
  }

  async function validateStudents() {
    if (!file || reading || disabled) return;
    setReading(true);
    setRows(null);
    setError("");
    try {
      const result = await parseClassRosterWorkbook(file, students);
      if (result.success) setRows(result.rows);
      else setError(result.message);
    } catch {
      setError("We could not read this workbook. Choose an Excel file and try again.");
    } finally {
      setReading(false);
    }
  }

  function applyStudents() {
    if (disabled || reading || !additions.length || tooMany) return;
    onApply(additions);
    notify(`${additions.length} ${additions.length === 1 ? "student" : "students"} selected. Save the class to apply the roster.`, "success");
    changeOpen(false);
  }

  return (
    <Dialog.Root open={open} onOpenChange={changeOpen}>
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" disabled={disabled} className="shrink-0"><Upload aria-hidden="true" />Upload Excel</Button>
      </Dialog.Trigger>
      <ClassUploadDialog
        icon={Users}
        title="Upload class roster"
        description="Match Excel rows to saved students before adding them to the class."
        busy={reading}
        disabled={disabled || !file || Boolean(rows && (!additions.length || tooMany))}
        action={rows ? "Save selection" : "Validate students"}
        onAction={rows ? applyStudents : validateStudents}
      >
        {!rows && <>
          <p className="leading-6">
            Use the first worksheet and put these headers in row 1. Format student numbers as <strong>Text</strong> to keep leading zeros.
            You can leave <strong>Middle Name</strong> blank or omit the column. Include up to 1,000 students.
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-xs" aria-label="Example Excel format">
              <thead className="bg-slate-100"><tr>{Object.values(rosterHeaders).map(header =>
                <th key={header} scope="col" className="p-2">{header}</th>)}</tr></thead>
              <tbody>
                <tr className="border-t"><td className="p-2 font-mono">0007</td><td className="p-2">De la Cruz</td><td className="p-2">Ana Marie</td><td className="p-2">Reyes</td></tr>
                <tr className="border-t"><td className="p-2 font-mono">0008</td><td className="p-2">Santos</td><td className="p-2">Ben</td><td className="p-2" /></tr>
              </tbody>
            </table>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={downloadTemplate}><Download />Download roster template</Button>
        </>}
        <WorkbookInput disabled={reading || disabled} onFile={chooseFile} />
        {error && <p role="alert" className="font-medium text-red-700">{error}</p>}
        {rows && <>
          <ValidationCounts items={[["To add", additions.length], ["Already selected", matched.length - additions.length], ["Unresolved", unresolved]]} />
          {unresolved > 0 && <p className="rounded-lg bg-red-50 p-3 text-xs leading-5 text-red-800">
            Unresolved rows will be skipped. Correct the flagged cells and upload again, or continue with the matched students.
          </p>}
          {tooMany && <p role="alert" className="text-red-700">A class can have up to 1,000 students. Reduce your selection before saving.</p>}
          <div className="max-h-64 overflow-auto rounded-lg border">
            <table className="w-full min-w-[35rem] text-left text-xs">
              <caption className="sr-only">Workbook rows matched against saved students</caption>
              <thead className="sticky top-0 z-10 bg-slate-100">
                <tr>{["Row", ...Object.values(rosterHeaders), "Result"].map(header =>
                  <th key={header} scope="col" className="p-2">{header}</th>)}</tr>
              </thead>
              <tbody>{rows.map(row => (
                <tr key={row.rowNumber} className="border-t align-top wrap-anywhere">
                  <td className="p-2 text-muted-foreground">{row.rowNumber}</td>
                  <td className="p-2 font-mono">{row.studentNumber || "—"}</td>
                  <td className="p-2">{row.lastName || "—"}</td>
                  <td className="p-2">{row.firstName || "—"}</td>
                  <td className="p-2">{row.middleName || "—"}</td>
                  <td className="w-36 p-2 font-medium">
                    {!row.studentId ? <span className="text-red-700">{row.message}</span>
                      : selected.has(row.studentId) ? <span className="text-muted-foreground">Already selected</span>
                      : <span className="text-emerald-700">{row.message}</span>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>}
        <p className="text-xs leading-5 text-muted-foreground">Existing selections are kept. Save the class after closing this dialog to apply the roster.</p>
      </ClassUploadDialog>
    </Dialog.Root>
  );
}
