import type { InteractiveTableColumn } from "@/components/portal/interactive-table";
import { formatStudentName } from "@/lib/utils";
import { formatAcademicLevel } from "@/lib/academic-levels";
import type { AcademicLevel, ApplicantType } from "@/lib/generated/prisma/enums";

export type StudentApplicationSummary = {
  id: string;
  applicantType: ApplicantType;
  program: { label: string };
  academicLevel: AcademicLevel;
  student: Parameters<typeof formatStudentName>[0] & {
    userImage?: string | null;
    email: string | null;
    phone: string | null;
    studentNumber: string | null;
  };
};

export const studentColumns = {
  student: {
    header: "Student",
    className: "min-w-48",
    sortValue: (row) => formatStudentName(row.student),
    cell: ({ student, applicantType }) => <>
      <div className="font-medium text-foreground">{formatStudentName(student)}</div>
      <div className="mt-1 text-xs capitalize text-muted-foreground">{applicantType} applicant</div>
    </>,
  },
  studentNumber: {
    header: "Student No.",
    className: "whitespace-nowrap text-muted-foreground",
    sortValue: (row) => row.student.studentNumber,
    cell: ({ student }) => student.studentNumber ?? "Pending",
  },
  program: {
    header: "Program",
    className: "min-w-44",
    sortValue: (row) => row.program.label + " " + formatAcademicLevel(row.academicLevel),
    cell: ({ program, academicLevel }) => <>
      <div className="font-medium text-foreground">{program.label}</div>
      <div className="mt-1 text-xs text-muted-foreground">{formatAcademicLevel(academicLevel)}</div>
    </>,
  },
  contact: {
    header: "Contact",
    className: "max-w-64 break-all",
    sortValue: (row) => row.student.email,
    cell: ({ student }) => <>
      <div className="text-muted-foreground">{student.phone || "No phone"}</div>
      <div className="mt-1 text-xs text-muted-foreground">{student.email || "No email"}</div>
    </>,
  },
} satisfies Record<string, InteractiveTableColumn<StudentApplicationSummary>>;
