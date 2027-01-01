"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { changeStudentStatusAction } from "../admission/actions";
import { usePortalToast } from "@/components/portal/toasts";
import { CircleAlert, CircleCheck, CircleMinus, Eye, MailQuestion, Pencil, X } from "lucide-react";
import { TableFilterMenu, type TableFilterControl } from "@/components/portal/table-filter-menu";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { statusCellClass, StatusTabs, studentColumns, studentSearchText, StudentSummary, studentTableLayout, type StudentApplicationSummary } from "@/components/portal/student-columns";
import { Button } from "@/components/ui/button";
import { studentStatuses } from "@/lib/admission/student-fields";
import type { StudentStatus } from "@/lib/generated/prisma/enums";
import { formatClassRosterName } from "@/lib/classes/roster-cross-match";
import { academicLevelOptions } from "@/lib/academic-levels";
import { cn, compareNaturalText } from "@/lib/utils";

export type StudentTableRow = StudentApplicationSummary & {
  account: "verified" | "unverified" | "none" | "ambiguous";
  updatedAt: string;
  updatedDate: string;
  student: StudentApplicationSummary["student"] & { studentStatus: StudentStatus };
};

const accountIndicators = {
  verified: { label: "Verified account", icon: CircleCheck, color: "text-emerald-700" },
  unverified: { label: "Unverified account", icon: MailQuestion, color: "text-amber-800" },
  none: { label: "No account", icon: CircleMinus, color: "text-muted-foreground" },
  ambiguous: { label: "Check duplicate email", icon: CircleAlert, color: "text-rose-700" },
};

const statusStyles = {
  Active: "bg-emerald-50 text-emerald-800",
  Graduated: "bg-violet-50 text-violet-800",
  Withdrawn: "bg-rose-50 text-rose-800",
  Transferred: "bg-sky-50 text-sky-800",
  Inactive: "bg-zinc-100 text-zinc-700",
} satisfies Record<StudentStatus, string>;

function StudentStatusSelect({ row }: { row: StudentTableRow }) {
  const notify = usePortalToast();
  const [saving, startSaving] = useTransition();
  const { student, id } = row;
  const name = formatClassRosterName(student);
  return (
    <select
      aria-label={`Status for ${name} (${student.studentNumber ?? id})`}
      value={student.studentStatus}
      disabled={saving}
      aria-busy={saving}
      className={cn("h-9 w-29 rounded-lg border border-current/15 px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-wait disabled:opacity-60", statusStyles[student.studentStatus])}
      onChange={(event) => {
        const next = event.currentTarget.value;
        startSaving(async () => {
          try {
            const result = await changeStudentStatusAction(id, student.studentStatus, next);
            if (result.success) notify(`${name} is now ${next}.`, "success");
            else notify(result.message, "error");
          } catch {
            notify("Unable to save the status. Refresh and try again.", "error");
          }
        });
      }}
    >
      {studentStatuses.map((value) => <option key={value} className="bg-background text-foreground">{value}</option>)}
    </select>
  );
}

const columns: InteractiveTableColumn<StudentTableRow>[] = [
  {
    ...studentColumns.student,
    cell: (row) => (
      <Link href={`/portal/students/${row.id}`} className="group block rounded-md focus-visible:outline-2 focus-visible:outline-ring">
        <StudentSummary row={row} />
      </Link>
    ),
  },
  studentColumns.studentNumber,
  studentColumns.program,
  studentColumns.branch,
  {
    ...studentColumns.contact,
    header: "Contact & portal",
    sortLabel: "Email",
    cell: (row) => {
      const { label, icon: Icon, color } = accountIndicators[row.account];
      return <>
        {studentColumns.contact.cell(row)}
        <span className={cn("mt-1 inline-flex items-center gap-1 text-xs font-medium", color)}>
          <Icon aria-hidden="true" className="size-3.5 shrink-0" />
          <span><span className="sr-only">E-portal: </span>{label}</span>
        </span>
      </>;
    },
  },
  { header: "Status", headerClassName: "w-35", className: statusCellClass,
    sortValue: (row) => row.student.studentStatus, cell: (row) => <StudentStatusSelect row={row} /> },
  {
    header: "Updated", className: "text-xs leading-5 text-muted-foreground", sortValue: (row) => Date.parse(row.updatedAt),
    cell: ({ updatedAt, updatedDate }) => <time dateTime={updatedAt}><span className="@[54rem]:hidden">Updated </span>{updatedDate}</time>,
  },
  { header: "Actions", headerClassName: "w-24 text-right", className: "w-20", cell: ({ id, student }) => (
    <div className="flex justify-end gap-1">
      <Button asChild variant="ghost" size="icon-sm" className="text-slate-600 hover:bg-violet-50 hover:text-violet-800">
        <Link href={`/portal/students/${id}`} title="View details" aria-label={`View details for ${formatClassRosterName(student)}`}>
          <Eye aria-hidden="true" />
        </Link>
      </Button>
      <Button asChild variant="ghost" size="icon-sm" className="text-slate-600 hover:bg-violet-50 hover:text-violet-800">
        <Link href={`/portal/students/${id}/edit`} title="Edit student" aria-label={`Edit ${formatClassRosterName(student)}`}>
          <Pencil aria-hidden="true" />
        </Link>
      </Button>
    </div>
  ) },
];

function searchValue(row: StudentTableRow) {
  return [studentSearchText(row), row.student.studentStatus, row.updatedDate].join(" ");
}

const emptyFilters = { yearLevel: "", program: "", branch: "", applicantType: "", status: "", account: "" };

export function StudentsTable({ students }: { students: StudentTableRow[] }) {
  const [filters, setFilters] = useState(emptyFilters);
  const { yearLevel, program, branch, applicantType, status, account } = filters;
  const levels = new Set(students.map((row) => row.academicLevel));
  const programs = [...new Set(students.map((row) => row.program.code))].sort(compareNaturalText);
  const branches = [...new Set(students.map((row) => row.branch.title))].sort(compareNaturalText);
  const controls: TableFilterControl<typeof emptyFilters>[] = [
    { name: "yearLevel", label: "Year level", all: "All year levels", options: academicLevelOptions.filter(({ value }) => levels.has(value)) },
    { name: "program", label: "Program", all: "All programs", options: programs.map((value) => ({ value, label: value })) },
    { name: "branch", label: "Branch", all: "All branches", options: branches.map((value) => ({ value, label: value })) },
    { name: "applicantType", label: "Applicant type", all: "All applicants", options: [
      { value: "new", label: "New applicant" }, { value: "existing", label: "Existing applicant" },
    ] },
    { name: "status", label: "Student status", all: "All statuses", options: studentStatuses.map((value) => ({ value, label: value })) },
    { name: "account", label: "E-portal account", all: "All accounts", options: [
      { value: "linked", label: "With account" },
      ...Object.entries(accountIndicators).map(([value, { label }]) => ({ value, label })),
    ] },
  ];
  const roster = students.filter((row) => {
    if (yearLevel && row.academicLevel !== yearLevel) return false;
    if (program && row.program.code !== program) return false;
    if (branch && row.branch.title !== branch) return false;
    if (applicantType && row.applicantType !== applicantType) return false;
    if (account === "linked") return row.account === "verified" || row.account === "unverified";
    return !account || row.account === account;
  });
  const tabs = ["", ...studentStatuses].map((value) => ({
    value, label: value || "All students",
    count: value ? roster.filter((row) => row.student.studentStatus === value).length : roster.length,
  }));

  return (
    <>
      <StatusTabs label="Filter by student status" filters={tabs} status={status} setStatus={(value) => setFilters({ ...filters, status: value })} />
      <InteractivePortalTable
        rows={status ? roster.filter((row) => row.student.studentStatus === status) : roster}
        columns={columns} rowKey={(row) => row.id} searchValue={searchValue}
        resetKey={JSON.stringify(filters)} resetBehavior="page"
        {...studentTableLayout}
        toolbarControls={
          <div className="flex min-w-0 items-center gap-2 @4xl:max-w-[42%]">
            <TableFilterMenu title="Filter students" controls={controls} filters={filters} emptyFilters={emptyFilters} onChange={setFilters} />
            {Object.values(filters).some(Boolean) && (
              <Button type="button" variant="ghost" size="sm" aria-label="Clear filters" onClick={() => setFilters(emptyFilters)}>
                <X aria-hidden="true" /><span className="hidden @sm:inline">Clear</span>
              </Button>
            )}
          </div>
        }
        searchLabel="Search students" searchPlaceholder="Search students"
        initialSort={{ column: "Updated", direction: "desc" }} rowLabel="students"
        emptyTitle={students.length ? "No students match these filters" : "No students yet"}
        emptyDescription={students.length ? "Try another search or clear the filters." : "Approved students will appear here."}
      />
    </>
  );
}
