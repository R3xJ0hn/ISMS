import "server-only";
import { createHash } from "node:crypto";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { academicSelection, calendarVersion, getClassCalendar } from "@/lib/academics/calendar";
import { requireGradeStaff } from "@/lib/auth";
import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";
import { formatDateTime, parseRecordId, readSingleFormValue, sanitizeText } from "@/lib/utils";
import { archiveWithGrades, archivedRecord, withOfficialGrades } from "./archived-grades";
import { ArchiveError, changedGrades, readGradeFile, reviewGrades, type ArchiveReview } from "./archive-validation";
import { refreshClassPages } from "./cache";
import { formatClassRosterName, formatRosterSurname } from "./roster-cross-match";
import { rosterStudentSelection } from "./roster-data";
import { getClassSummary } from "./spreadsheet";

const archiveClassSelection = {
  id: true, classCode: true, subjectName: true, status: true, updatedAt: true, spreadsheetUrl: true, ...academicSelection,
  archives: archiveWithGrades(),
  students: { orderBy: { studentId: "asc" }, select: { student: { select: rosterStudentSelection } } },
} satisfies Prisma.ClassSelect;
type ArchiveClass = Prisma.ClassGetPayload<{ select: typeof archiveClassSelection }>;
type StaffRole = Awaited<ReturnType<typeof requireGradeStaff>>["role"];
const changed = "The class, roster or grades changed. Review the current records before confirming.";
const digest = (data: unknown) => createHash("sha256").update(JSON.stringify(data, (_, v) => typeof v === "bigint" ? String(v) : v)).digest("hex");

export type ArchiveResult = {
  success: boolean;
  message: string;
  review?: Omit<ArchiveReview, "grades"> & {
    grades: (ArchiveReview["grades"][number] & { lastName: string; firstName: string; middleName: string | null })[];
    changes: { studentId: string; field: string; before: string | null; after: string | null }[];
    fingerprint: string; count: number; periods: string[]; version: number;
  };
};

function checkAccess(record: ArchiveClass, role: StaffRole, source: string) {
  const official = record.archives[0];
  if (role === "registrar" && (source !== "excel" || record.status !== "locked" || official)) {
    throw new ArchiveError("Registrars can upload the first Excel archive for an already locked class.");
  }
  if (source === "excel" && !official && record.status !== "locked" && record.spreadsheetUrl?.trim()) {
    throw new ArchiveError("Use the connected Google Sheet for the first archive of a live class.");
  }
  if (source === "reopen") {
    if (record.status !== "locked") throw new ArchiveError(changed);
  } else if (official && (record.status !== "gradeFinalization" || !official.reopenedAt)) {
    throw new ArchiveError("Reopen the class for correction before replacing official grades.");
  }
}

async function loadClass(id: bigint, db: Prisma.TransactionClient, role: StaffRole, source: string) {
  const row = await db.class.findFirst({ where: { id, teacher: visibleClassTeacherWhere }, select: archiveClassSelection });
  if (!row) throw new ArchiveError("This class is no longer available.");
  const record = withOfficialGrades(row);
  if (row.archives.length && !record.archives.length) throw new ArchiveError("The official version is missing. Check the archive history.");
  checkAccess(record, role, source);
  return record;
}

function classVersion(record: ArchiveClass) {
  return digest([record.id, record.status, record.updatedAt, record.spreadsheetUrl, record.archives,
    calendarVersion(getClassCalendar(record)), record.students]);
}

export async function publishClassGrades(form: FormData): Promise<ArchiveResult> {
  const staff = await requireGradeStaff();
  const id = parseRecordId(readSingleFormValue(form, "classId"));
  const source = readSingleFormValue(form, "source");
  const actor = BigInt(staff.id);
  if (!id || (source !== "googleSheets" && source !== "excel" && source !== "reopen")) {
    return { success: false, message: "Select a valid class and grade source." };
  }
  try {
    const initial = await loadClass(id, prisma, staff.role, source);
    if (initial.status !== readSingleFormValue(form, "expectedStatus") ||
      String(initial.archives[0]?.version ?? 0) !== readSingleFormValue(form, "expectedVersion")) throw new ArchiveError(changed);
    const calendar = getClassCalendar(initial);
    const version = classVersion(initial);
    const prior = initial.archives[0];
    const currentVersion = prior?.version ?? 0;
    const next = currentVersion + 1;
    const reason = sanitizeText(readSingleFormValue(form, "reason"));
    let grades: ReturnType<typeof changedGrades> = [];
    if (source === "reopen") {
      if (initial.archives.length && (!reason || reason.length > 500)) throw new ArchiveError("Enter a reason for reopening, up to 500 characters.");
    } else {
      const roster = initial.students.map(({ student }) => ({
        ...student, id: String(student.id), name: formatClassRosterName(student),
      }));
      const previous = prior?.grades ?? [];
      if (prior) {
        const ids = new Set(previous.map(g => String(g.studentId)));
        if (ids.size !== roster.length || roster.some(student => !ids.has(student.id))) {
          throw new ArchiveError("The roster differs from the official grade archive. Check enrollment before correcting grades.");
        }
      }
      let rows;
      if (source === "excel") {
        const file = form.get("file");
        if (!(file instanceof File)) throw new ArchiveError("Choose your grade file.");
        const byNumber = new Map(previous.map(archivedRecord).map(grade => [grade.studentNumber.trim(), grade]));
        rows = await readGradeFile(file, calendar.periods, byNumber);
      } else {
        if (!initial.spreadsheetUrl) throw new ArchiveError("No Google Sheet is connected. Upload an Excel file or connect a sheet first.");
        const summary = await getClassSummary(initial.spreadsheetUrl, calendar);
        if (!summary.success) throw new ArchiveError(summary.message);
        rows = summary.students;
      }
      const review = reviewGrades(rows, roster, calendar, source === "excel");
      grades = changedGrades(review, previous);
      const names = new Map(calendar.periods.map(p => [p.key, p.name]));
      names.set("average", "Average").set("equivalent", "Equivalent").set("notes", "Notes");
      const changes = grades.flatMap(g => g.changes.map(({ field, before, after }) => ({
        studentId: g.studentId, field: names.get(field) ?? field, before, after,
      })));
      const fingerprint = digest([staff.id, version, source, review, changes]);
      const confirmation = readSingleFormValue(form, "fingerprint");
      if (!confirmation || review.errors.length || confirmation !== fingerprint) {
        const byId = new Map(roster.map(student => [student.id, student]));
        const preview = review.grades.map(grade => {
          const student = byId.get(grade.studentId)!;
          return { ...grade, lastName: formatRosterSurname(student), firstName: student.firstName, middleName: student.middleName };
        });
        return {
          success: false,
          message: review.errors.length ? "Resolve these issues before archiving." : confirmation ? changed :
            !grades.length ? "No changes found. Re-lock the class to keep the current version." :
            prior ? "Only the changes below will be saved." : "Review these results before locking.",
          review: { ...review, grades: preview, changes, fingerprint, count: roster.length, periods: calendar.periods.map(p => p.name),
            version: grades.length ? next : currentVersion },
        };
      }
      // The fingerprint above binds each index to this exact list of warnings.
      const confirmations = form.getAll("confirmedWarning");
      const confirmed = new Set(confirmations);
      if (confirmations.length !== review.warnings.length || review.warnings.some((_, index) => !confirmed.has(String(index)))) {
        throw new ArchiveError("Review and confirm each flagged item before locking grades.");
      }
      if (review.grades.length !== roster.length || !roster.length) throw new ArchiveError(changed);
    }
    // Do not hold a database lock while fetching Google or parsing Excel.
    const current = await requireGradeStaff();
    if (current.id !== staff.id || current.role !== staff.role) throw new ArchiveError("Your access changed. Reload the page.");
    await prisma.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM classes WHERE id = ${id} FOR UPDATE`);
      const record = await loadClass(id, tx, current.role, source);
      if (classVersion(record) !== version) throw new ArchiveError(changed);
      const official = record.archives[0];
      if (source === "reopen") {
        if (official) await tx.gradeArchive.update({
          where: { id: official.id, isCurrent: true },
          data: { reopenedAt: new Date(), reopenedBy: actor, revisionReason: reason },
        });
        await tx.class.update({ where: { id }, data: { status: "gradeFinalization" } });
        return;
      }
      if (!grades.length) {
        if (!official) throw new ArchiveError(changed);
        await tx.class.update({ where: { id }, data: { status: "locked" } });
        return;
      }
      if (official) await tx.gradeArchive.update({ where: { id: official.id, isCurrent: true }, data: { isCurrent: false } });
      const archive = await tx.gradeArchive.create({
        data: { classId: id, academicTermId: record.academicTermId, lockedBy: actor, studentCount: record.students.length, version: next, source },
        select: { id: true },
      });
      const saved = await tx.studentGrade.createManyAndReturn({
        data: grades.map(g => {
          const changedFields = g.changes.map(change => change.field);
          return {
            archiveId: archive.id, studentId: BigInt(g.studentId), changedFields,
            average: !official || changedFields.includes("average") ? g.average : null,
            equivalent: !official || changedFields.includes("equivalent") ? g.remarks : null,
            notes: !official || changedFields.includes("notes") ? g.note : null,
          };
        }),
        select: { id: true, studentId: true },
      });
      const ids = new Map(saved.map(s => [String(s.studentId), s.id]));
      const periods = grades.flatMap(g => record.academicTerm.periods.flatMap(p => {
        if (official && !g.changes.some(change => change.field === p.key)) return [];
        const grade = g.periodGrades[p.key];
        return grade == null ? [] : [{ studentGradeId: ids.get(g.studentId)!, gradingPeriodId: p.id, periodName: p.name, position: p.position, grade }];
      }));
      if (periods.length) await tx.studentPeriodGrade.createMany({ data: periods });
      await tx.class.update({ where: { id }, data: { status: "locked" } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
    refreshClassPages(id, "class");
    return { success: true, message: source === "reopen" ? "Class reopened for grade finalization." :
      !grades.length ? initial.classCode + " re-locked. Version " + currentVersion + " remains official." :
      initial.classCode + " locked. Saved " + grades.length + " student " + (grades.length === 1 ? "record" : "records") + " in version " + next + "." };
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (error instanceof ArchiveError) return { success: false, message: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2034","P2025"].includes(error.code)) return { success: false, message: changed };
    console.error("Class grade archive operation failed.", error instanceof Prisma.PrismaClientKnownRequestError ? error.code : "Read or write error");
    return { success: false, message: "Unable to process the grade report. Check the file or sheet and refresh the class." };
  }
}

export async function archiveHistory(classId: bigint) {
  await requireGradeStaff();
  const entries = await prisma.gradeArchive.findMany({
    where: { classId }, orderBy: { version: "desc" },
    select: { version: true, isCurrent: true, lockedAt: true, reopenedAt: true, revisionReason: true, source: true,
      studentCount: true, lockedBy: true, reopenedBy: true, _count: { select: { grades: true } } },
  });
  return entries.map(item => ({ ...item, lockedBy: String(item.lockedBy), reopenedBy: item.reopenedBy?.toString(),
    lockedAt: formatDateTime(item.lockedAt), reopenedAt: item.reopenedAt ? formatDateTime(item.reopenedAt) : null }));
}
