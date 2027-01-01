"use client";

import { useState } from "react";
import { AdmittedStudentActions } from "./admitted-student-actions";
import { AdmissionBranchFilter, ApplicationStatusSelect } from "./admission-controls";
import { InteractivePortalTable, type InteractiveTableColumn } from "@/components/portal/interactive-table";
import {
  filterSelectClass, statusCellClass, StatusTabs, studentColumns, studentSearchText,
  studentTableLayout, type StudentApplicationSummary,
} from "@/components/portal/student-columns";
import { getApplicationStatusLabel, getApplicationStatusRank } from "@/lib/admission/status";
import { formatClassRosterName } from "@/lib/classes/roster-cross-match";
import { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { cn } from "@/lib/utils";

export type AdmissionTableRow = StudentApplicationSummary & {
  applicationStatus: ApplicationStatus;
  submittedAt: string | null;
  submittedDate: string;
};

const filterStatuses = [ApplicationStatus.updated, ApplicationStatus.reviewing, ApplicationStatus.draft, ApplicationStatus.rejected];
const tableStatus = (status: ApplicationStatus) => status === ApplicationStatus.submitted ? ApplicationStatus.reviewing : status;

const columns: InteractiveTableColumn<AdmissionTableRow>[] = [
  { ...studentColumns.student, header: "Applicant" },
  studentColumns.studentNumber,
  { ...studentColumns.program, className: "min-w-0 [overflow-wrap:anywhere]" },
  studentColumns.branch,
  studentColumns.contact,
  {
    header: "Status", headerClassName: "w-32", className: cn(statusCellClass, "col-span-1 col-start-2 text-right"),
    sortValue: (row) => getApplicationStatusRank(row.applicationStatus),
    cell: (row) => row.applicationStatus === ApplicationStatus.draft ? (
      <span className="inline-flex rounded-md bg-zinc-100 px-2.5 py-1.5 text-xs font-medium text-zinc-600">Draft</span>
    ) : (
      <ApplicationStatusSelect applicationId={row.id} name={formatClassRosterName(row.student)} status={tableStatus(row.applicationStatus)} />
    ),
  },
  {
    header: "Submitted", className: "text-xs leading-5 text-muted-foreground",
    sortValue: (row) => row.submittedAt ? Date.parse(row.submittedAt) : null,
    cell: (row) => row.submittedAt
      ? <time dateTime={row.submittedAt}><span className="@[54rem]:hidden">Submitted </span>{row.submittedDate}</time>
      : "Not submitted",
  },
  {
    header: "Actions", headerClassName: "w-24 text-right", className: "w-20",
    cell: (row) => <AdmittedStudentActions applicationId={row.id} name={formatClassRosterName(row.student)} />,
  },
];

function searchValue(row: AdmissionTableRow) {
  return [studentSearchText(row), getApplicationStatusLabel(tableStatus(row.applicationStatus)),
    row.submittedAt ? row.submittedDate : "Not submitted"].join(" ");
}

export function AdmissionsTable({ applications, branches, selectedBranchId }: {
  applications: AdmissionTableRow[];
  branches: Array<{ id: string; title: string }>;
  selectedBranchId: string;
}) {
  const [status, setStatus] = useState("");
  const [applicantType, setApplicantType] = useState("");
  const applicants = applicantType ? applications.filter((row) => row.applicantType === applicantType) : applications;
  const filters = ["", ...filterStatuses].map((value) => ({
    value, label: value ? getApplicationStatusLabel(value) : "All applications",
    count: value ? applicants.filter((row) => tableStatus(row.applicationStatus) === value).length : applicants.length,
  }));

  return (
    <>
      <StatusTabs label="Filter by application status" filters={filters} status={status} setStatus={setStatus} />
      <InteractivePortalTable
        {...studentTableLayout}
        rows={status ? applicants.filter((row) => tableStatus(row.applicationStatus) === status) : applicants}
        columns={columns} rowKey={(row) => row.id} searchValue={searchValue}
        resetKey={JSON.stringify([selectedBranchId, status, applicantType])} resetBehavior="page"
        searchLabel="Search admissions" searchPlaceholder="Search applicants"
        initialSort={{ column: "Status", direction: "asc" }} rowLabel="applications"
        emptyTitle={status || applicantType || selectedBranchId ? "No applications match these filters" : "No applications yet"}
        emptyDescription={status || applicantType || selectedBranchId ? "Try another status, applicant type, or branch." : "New applications will appear here for review."}
        sortSelectClassName="min-w-0 w-[calc(50%-0.375rem)] @2xl:w-32"
        toolbarControls={<>
          <select aria-label="Filter by application status" value={status} onChange={(event) => setStatus(event.target.value)}
            className={cn(filterSelectClass, "w-[calc(50%-0.375rem)] @2xl:flex-1 @[54rem]:hidden")}>
            {filters.map(({ value, label, count }) => <option key={value} value={value}>{value ? label : "All statuses"} ({count})</option>)}
          </select>
          <select aria-label="Applicant type" value={applicantType} onChange={(event) => setApplicantType(event.target.value)}
            className={cn(filterSelectClass, "w-[calc(50%-0.375rem)] @2xl:w-32")}>
            <option value="">All applicants</option>
            <option value="new">New</option>
            <option value="existing">Existing</option>
          </select>
          <AdmissionBranchFilter branches={branches} selectedBranchId={selectedBranchId} />
        </>}
      />
    </>
  );
}
