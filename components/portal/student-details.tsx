import Image from "next/image";
import { Contact, GraduationCap, Landmark, School, UserRound, UsersRound, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { formatAcademicLevel } from "@/lib/academic-levels";
import type { AdmittedStudentQueryResult } from "@/lib/admission/records";
import { formatClassRosterName } from "@/lib/classes/roster-cross-match";
import { studentThumbnailColor } from "@/lib/portal/classroom-colors";
import { cn, formatAddress, formatAge, formatDate, formatDateTime, formatProgramType, formatStudentName, getInitials } from "@/lib/utils";

function Field({ label, value, wide }: { label: string; value?: string | null; wide?: boolean }) {
  return (
    <div className={cn("min-w-0", wide && "col-span-full")}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 text-sm wrap-anywhere", value ? "font-medium" : "text-muted-foreground")}>
        {value || "Not provided"}
      </dd>
    </div>
  );
}

function Details({ title, icon: Icon, badge, children }: {
  title: string; icon: LucideIcon; badge?: ReactNode; children: ReactNode;
}) {
  return (
    <section className="@container min-w-0 rounded-2xl border bg-card px-4 shadow-xs sm:px-5">
      <div className="flex flex-wrap items-center gap-2 border-b py-3.5">
        <Icon className="size-4.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
        <h2 className="mr-auto font-semibold tracking-tight">{title}</h2>
        {badge}
      </div>
      {children ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 py-4 @lg:grid-cols-3">{children}</dl>
      ) : (
        <p className="py-4 text-sm text-muted-foreground">No information on file.</p>
      )}
    </section>
  );
}

export function StudentProfile({ application, userImage }: {
  application: AdmittedStudentQueryResult;
  userImage: string | null;
}) {
  const { student, program, branch } = application;
  const name = formatClassRosterName(student);
  return (
    <div className="grid items-center gap-x-4 gap-y-2 @xl:grid-cols-[1fr_1fr] @4xl:grid-cols-[1.35fr_1.3fr_0.8fr]">
      <div className="flex min-w-0 items-center gap-2.5 @xl:gap-3">
        {userImage ? (
          <Image src={userImage} alt={`${name}'s photo`} width={52} height={52} unoptimized
            className="size-10 shrink-0 rounded-full object-cover ring-2 ring-card @xl:size-13" />
        ) : (
          <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold ring-2 ring-card @xl:size-13 @xl:text-lg", studentThumbnailColor(String(student.id)))}>
            {getInitials(`${student.firstName.split(" ")[0]} ${student.lastName}`)}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-base leading-tight font-semibold tracking-tight wrap-anywhere @xl:text-lg">{name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="text-muted-foreground">Student No. <strong className="font-medium text-foreground tabular-nums wrap-anywhere">{student.studentNumber || "Pending"}</strong></span>
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium",
              student.studentStatus === "Active" ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : "bg-muted text-muted-foreground")}>
              <span className="size-1.5 rounded-full bg-current" />{student.studentStatus}
            </span>
          </div>
        </div>
      </div>
      <div className="grid min-w-0 gap-1.5 text-xs leading-4 wrap-anywhere @xl:border-l @xl:pl-4 @4xl:contents">
        <div className="flex min-w-0 gap-2 @4xl:border-l @4xl:pl-4">
          <GraduationCap aria-hidden="true" className="size-4 shrink-0 text-violet-600 dark:text-violet-400 @xl:mt-0.5" />
          <div>
            <p className="font-semibold @xl:text-sm">{program.code} · {program.label}</p>
            <p className="mt-0.5 text-muted-foreground">{formatProgramType(program.programType)} · {formatAcademicLevel(application.academicLevel)}</p>
          </div>
        </div>
        <p className="flex min-w-0 items-start gap-2 font-medium @4xl:border-l @4xl:pl-4">
          <Landmark aria-hidden="true" className="size-4 shrink-0 text-violet-600 dark:text-violet-400 @4xl:mt-0.5" />
          <span><span className="@4xl:text-sm">{branch.title}</span> <span className="font-normal text-muted-foreground @4xl:mt-0.5 @4xl:block">{branch.slug}</span></span>
        </p>
      </div>
    </div>
  );
}

export function StudentDetails({ application }: { application: AdmittedStudentQueryResult }) {
  const { student, lastSchool } = application;
  const primary = student.guardians[0];
  const guardian = primary?.guardian;
  const hasSchoolHistory = lastSchool || application.LSSchoolYearEnd || application.LSAttainedLevelText || application.LSGraduationDate;

  return (
    <>
      <div className="grid gap-4 @3xl:grid-cols-2">
        <Details title="Personal information" icon={UserRound}>
          <Field label="Date of birth" value={student.birthDate && formatDate(student.birthDate)} />
          <Field label="Age" value={formatAge(student.birthDate)} />
          <Field label="Gender" value={student.gender} />
          <Field label="Civil status" value={student.civilStatus} />
          <Field label="Citizenship" value={student.citizenship} />
          <Field label="Religion" value={student.religion} />
          <Field label="Place of birth" value={student.birthplace} wide />
        </Details>
        <Details title="Contact details" icon={Contact}>
          <Field label="Email address" value={student.email} />
          <Field label="Phone number" value={student.phone} />
          <Field label="Facebook" value={student.facebookAccount} />
          <Field label="Home address" value={formatAddress(student.address)} wide />
        </Details>
        <Details title="Primary guardian" icon={UsersRound}>
          {guardian && <>
            <Field label="Full name" value={formatStudentName(guardian)} wide />
            <Field label="Relationship" value={primary.relationship} />
            <Field label="Contact number" value={guardian.contactNumber} />
            <Field label="Occupation" value={guardian.occupation} />
          </>}
        </Details>
        <Details title="Last school attended" icon={School} badge={lastSchool && (
          <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium capitalize", {
            verified: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
            pending: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
            rejected: "bg-red-500/10 text-red-800 dark:text-red-300",
          }[lastSchool.verificationStatus])}>{lastSchool.verificationStatus}</span>
        )}>
          {hasSchoolHistory && <>
            {lastSchool && <>
              <Field label="School name" value={[lastSchool.schoolName, lastSchool.shortName].filter(Boolean).join(" · ")} wide />
              <Field label="School ID" value={lastSchool.schoolId} />
              <Field label="School type" value={lastSchool.schoolType} />
            </>}
            <Field label="School year" value={application.LSSchoolYearEnd} />
            <Field label="Level attained" value={application.LSAttainedLevelText} />
            <Field label="Graduation date" value={application.LSGraduationDate && formatDate(application.LSGraduationDate)} />
            {lastSchool && <Field label="School address" value={formatAddress(lastSchool.address)} wide />}
          </>}
        </Details>
      </div>

      <footer className="mt-3 flex flex-wrap gap-x-5 gap-y-1 px-1 text-xs leading-5 text-muted-foreground">
        <span>{application.applicantType === "new" ? "New" : "Existing"} applicant</span>
        {application.submittedAt && <span>Submitted {formatDateTime(application.submittedAt)}</span>}
        <span>Last updated {formatDateTime(application.updatedAt)}</span>
      </footer>
    </>
  );
}
