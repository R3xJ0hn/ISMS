"use client";

import Link from "next/link";
import { useState } from "react";
import { Eye, Pencil } from "lucide-react";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import { studentColumns, type StudentApplicationSummary } from "@/components/portal/student-columns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { formatAcademicLevel } from "@/lib/academic-levels";
import { studentStatuses } from "@/lib/admission/student-fields";
import type { StudentStatus } from "@/lib/generated/prisma/enums";
import { formatStudentName, getInitials } from "@/lib/utils";

export type StudentTableRow = StudentApplicationSummary & {
  updatedAt: string;
  updatedDate: string;
  student: StudentApplicationSummary["student"] & { studentStatus: StudentStatus };
  branch: { title: string };
};

const columns: InteractiveTableColumn<StudentTableRow>[] = [
  { header: "Photo", className: "w-16", cell: (row) => (
    <Avatar className="size-10">
      <AvatarImage src={row.student.userImage ?? undefined} alt={`Profile photo for ${formatStudentName(row.student)}`} className="object-cover" />
      <AvatarFallback>{getInitials(formatStudentName(row.student))}</AvatarFallback>
    </Avatar>
  ) },
  studentColumns.studentNumber,
  studentColumns.student,
  { header: "Status", sortValue: (row) => row.student.studentStatus, cell: ({ student }) => (
    <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${student.studentStatus === "Active"
      ? "bg-emerald-50 text-emerald-800" : student.studentStatus === "Graduated" ? "bg-violet-50 text-violet-800" : "bg-slate-100 text-slate-700"}`}>
      {student.studentStatus}
    </span>
  ) },
  studentColumns.program,
  { header: "Branch", className: "text-muted-foreground", sortValue: (row) => row.branch.title, cell: (row) => row.branch.title },
  studentColumns.contact,
  { header: "Updated", className: "whitespace-nowrap text-muted-foreground", sortValue: (row) => Date.parse(row.updatedAt), cell: (row) => row.updatedDate },
  { header: "Actions", className: "w-1 whitespace-nowrap", cell: (row) => (
    <div className="flex items-center gap-2">
      <Button asChild variant="outline" size="sm">
        <Link href={`/portal/students/${row.id}`} aria-label={`View details for ${formatStudentName(row.student)}`}>
          <Eye aria-hidden="true" />View details
        </Link>
      </Button>
      <Button asChild variant="outline" size="sm">
        <Link href={`/portal/students/${row.id}/edit`} aria-label={`Edit ${formatStudentName(row.student)}`}>
          <Pencil aria-hidden="true" />Edit
        </Link>
      </Button>
    </div>
  ) },
];

function searchValue(row: StudentTableRow) {
  return [formatStudentName(row.student), row.student.studentNumber ?? "Pending", row.applicantType,
    row.program.label, formatAcademicLevel(row.academicLevel), row.branch.title,
    row.student.phone ?? "", row.student.email, row.student.studentStatus, row.updatedDate].join(" ");
}

export function StudentsTable({ students }: { students: StudentTableRow[] }) {
  const [status, setStatus] = useState("");
  return (
    <InteractivePortalTable
      rows={status ? students.filter((row) => row.student.studentStatus === status) : students}
      columns={columns} rowKey={(row) => row.id} searchValue={searchValue}
      resetKey={status} resetBehavior="page"
      toolbarControls={
        <select aria-label="Filter by student status" value={status} onChange={(event) => setStatus(event.target.value)}
          className="h-10 w-full rounded-lg border bg-background px-3 text-sm sm:w-48">
          <option value="">All student statuses</option>
          {studentStatuses.map((value) => <option key={value}>{value}</option>)}
        </select>
      }
      searchLabel="Search students" searchPlaceholder="Search student number, name, program, branch, or contact..."
      initialSort={{ column: "Updated", direction: "desc" }} rowLabel="students" emptyTitle={status ? "No students with this status" : "No students yet"}
      className="min-w-225" cellClassName="px-4 py-3 align-middle"
    />
  );
}
