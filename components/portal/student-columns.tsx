import type { InteractiveTableColumn } from "@/components/portal/interactive-table";
import { StudentIdentity } from "@/components/portal/student-identity";
import { cn, formatStudentName } from "@/lib/utils";
import { formatAcademicLevel } from "@/lib/academic-levels";
import { formatClassRosterName } from "@/lib/classes/roster-cross-match";
import type { AcademicLevel, ApplicantType } from "@/lib/generated/prisma/enums";

export type StudentApplicationSummary = {
  id: string;
  applicantType: ApplicantType;
  program: { label: string; code: string };
  branch: { title: string };
  academicLevel: AcademicLevel;
  student: Parameters<typeof formatStudentName>[0] & {
    userImage?: string | null;
    email: string | null;
    phone: string | null;
    studentNumber: string | null;
  };
};

export function StudentSummary({ row }: { row: StudentApplicationSummary }) {
  const { student, applicantType, id } = row;
  return (
    <StudentIdentity id={student.studentNumber ?? id} name={formatClassRosterName(student)} imageUrl={student.userImage}
      nameClassName="font-semibold group-hover:text-violet-700 group-hover:underline underline-offset-4"
      secondary={<span className="mt-1 block text-xs text-muted-foreground">
        <span className="font-mono text-slate-600">{student.studentNumber ?? "Number pending"}</span>
        <span className="mx-1.5 text-slate-300">·</span><span className="capitalize">{applicantType} applicant</span>
      </span>} />
  );
}

export function studentSearchText(row: StudentApplicationSummary) {
  return [formatClassRosterName(row.student), formatStudentName(row.student), row.student.studentNumber ?? "Pending",
    row.applicantType, row.program.code, row.program.label, formatAcademicLevel(row.academicLevel), row.branch.title,
    row.student.phone, row.student.email].join(" ");
}

export const studentColumns = {
  student: {
    header: "Student", headerClassName: "w-[25%]", className: "col-span-2 @sm:col-span-1",
    sortValue: (row) => formatClassRosterName(row.student),
    cell: (row) => <StudentSummary row={row} />,
  },
  // Preserve sort options for fields grouped into other cells.
  studentNumber: {
    header: "Student No.", headerClassName: "hidden", className: "hidden",
    sortValue: (row) => row.student.studentNumber, cell: () => null,
  },
  program: {
    header: "Program", headerClassName: "w-[19%]",
    sortValue: (row) => row.program.code + " " + formatAcademicLevel(row.academicLevel),
    className: "col-span-2 @lg:col-span-1 [overflow-wrap:anywhere]",
    cell: ({ program, academicLevel, branch }) => <>
      <span className="font-semibold text-violet-800" title={program.label}>{program.code}</span>
      <span className="ml-2 text-xs text-slate-600">{formatAcademicLevel(academicLevel)}</span>
      <div className="mt-1 text-xs text-muted-foreground">{branch.title}</div>
    </>,
  },
  branch: {
    header: "Branch", headerClassName: "hidden", className: "hidden",
    sortValue: (row) => row.branch.title, cell: () => null,
  },
  contact: {
    header: "Contact", headerClassName: "w-[18%]", className: "col-span-2 @lg:col-span-1 [overflow-wrap:anywhere]",
    sortValue: (row) => row.student.email,
    cell: ({ student }) => <>
      <div className="text-muted-foreground">{student.phone || "No phone"}</div>
      <div className="mt-1 text-xs text-muted-foreground">{student.email || "No email"}</div>
    </>,
  },
} satisfies Record<string, InteractiveTableColumn<StudentApplicationSummary>>;

export const statusCellClass = "row-start-2 col-span-2 @sm:col-span-1 @sm:col-start-2 @sm:row-start-1 @sm:text-right @[54rem]:text-left";
export const filterSelectClass = "h-9 min-w-0 rounded-md border bg-background px-2 text-xs focus-visible:outline-2 focus-visible:outline-ring";

export function StatusTabs({ label, filters, status, setStatus }: {
  label: string;
  filters: { value: string; label: string; count: number }[];
  status: string;
  setStatus: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="hidden gap-4 overflow-x-auto whitespace-nowrap border-b px-4 @[54rem]:flex">
      {filters.map(({ value, label, count }) => (
        <button type="button" key={value} aria-pressed={status === value} onClick={() => setStatus(value)}
          className="flex items-center gap-1.5 border-b-2 border-transparent py-3 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:border-violet-600 aria-pressed:text-violet-700">
          {label}<span className={cn("rounded-md px-1.5 py-0.5 text-xs tabular-nums", status === value ? "bg-violet-50" : "bg-muted")}>{count}</span>
        </button>
      ))}
    </div>
  );
}

export const studentTableLayout = {
  searchContainerClassName: "sm:w-full sm:min-w-0 sm:max-w-none sm:flex-none @[54rem]:w-auto @[54rem]:grow",
  className: `@[54rem]:table-fixed [&_thead]:bg-slate-50 [&_thead]:text-slate-600 [&_thead_button]:normal-case [&_thead]:normal-case
    @max-[54rem]:block @max-[54rem]:[&_thead]:hidden @max-[54rem]:[&_tbody]:block @max-[54rem]:[&_tr]:grid
    @max-[54rem]:[&_tr]:grid-cols-[minmax(0,1fr)_auto] @lg:@max-[54rem]:[&_tr]:grid-cols-2 @lg:@max-[54rem]:[&_td:last-child]:justify-self-end
    @max-[54rem]:[&_tr]:items-center @max-[54rem]:[&_tr]:gap-3 @max-[54rem]:[&_tr]:p-4
    @max-[54rem]:[&_td[colspan]]:col-span-2 @[54rem]:[&_th]:px-3`,
  cellClassName: "min-w-0 align-middle @[54rem]:px-3 @[54rem]:py-3",
};
