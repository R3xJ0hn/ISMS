"use client";

import { ChevronDown, Download, FileSpreadsheet } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useRef, useState } from "react";
import { useClassroomTheme } from "./classroom-theme";
import { usePortalToast } from "@/components/portal/toasts";
import { Button } from "@/components/ui/button";
import type { ClassGradeExportDetails, ClassGradeExportStudent } from "@/lib/classes/grade-export";

export function ExportGrades({ students, exportDetails }: {
  students: ClassGradeExportStudent[];
  exportDetails: ClassGradeExportDetails;
}) {
  const theme = useClassroomTheme();
  const notify = usePortalToast();
  const exportingRef = useRef(false);
  const [exporting, setExporting] = useState(false);

  async function exportExcel() {
    if (exportingRef.current || !students.length) return;
    exportingRef.current = true;
    setExporting(true);
    try {
      const [exporter, XLSX] = await Promise.all([
        import("@/lib/classes/grade-export"),
        import("xlsx"),
      ]);
      XLSX.writeFile(
        exporter.createClassGradesWorkbook(exportDetails, students),
        exporter.classGradesExportFilename(exportDetails.classCode),
        { bookType: "xlsx", compression: true },
      );
    } catch {
      notify("Unable to export class grades right now. Please try again.", "error");
    } finally {
      exportingRef.current = false;
      setExporting(false);
    }
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button size="sm" type="button" disabled={!students.length || exporting} aria-busy={exporting} title="Export"
          className="h-9 bg-violet-700 text-white hover:bg-violet-800">
          <Download aria-hidden="true" />
          <span className="sr-only @md:not-sr-only">{exporting ? "Exporting..." : "Export"}</span>
          <ChevronDown aria-hidden="true" className="hidden @md:block" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6}
          className={`${theme} z-[80] max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg`}>
          <DropdownMenu.Label className="px-3 py-2 text-xs text-muted-foreground">
            All enrolled students ({students.length})
          </DropdownMenu.Label>
          <DropdownMenu.Item onSelect={exportExcel} disabled={exporting}
            className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm outline-none focus:bg-muted">
            <FileSpreadsheet aria-hidden="true" className="size-4 text-emerald-700 dark:text-emerald-300" />
            Excel (.xlsx)
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
