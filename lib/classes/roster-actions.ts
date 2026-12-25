import "server-only";

import { revalidateTag } from "next/cache";
import { refreshClassPages, rosterCacheTag } from "./cache";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { requireSuperAdmin } from "@/lib/auth";
import { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";
import { parseRecordId, readSingleFormValue } from "@/lib/utils";
import { canAdmitRosterRow, canEnrollRosterRow, compareClassRoster, type ClassRosterComparison, type SheetRosterStudent } from "./roster-cross-match";
import { getRosterDatabaseStudents, rosterStudentSelection } from "./roster-data";
import { getClassRoster } from "./spreadsheet";
import { normalizeSpreadsheetUrl } from "./validation";

export type CrossMatchEnrollmentResult = { success: boolean; message: string };
type Operation = "enroll" | "unenroll";
const changedMessage = "The class or student list changed. Refresh the cross-match and try again.";
const classSelection = {
  id: true, status: true, updatedAt: true, spreadsheetUrl: true,
  students: { select: { student: { select: rosterStudentSelection } } },
} as const satisfies Prisma.ClassSelect;
type ManagedClass = Prisma.ClassGetPayload<{ select: typeof classSelection }>;

export class EnrollmentError extends Error {}

function eligible(comparison: ClassRosterComparison, operation: Operation, studentId: string) {
  if (operation === "unenroll") return comparison.missingStudents.some((student) => student.id === studentId);
  const rows = comparison.rows.filter((row) => row.databaseId === studentId);
  return rows.length === 1 && canEnrollRosterRow(rows[0]);
}

function verifyClass(record: ManagedClass | null, expectedUrl: string) {
  if (!record || normalizeSpreadsheetUrl(record.spreadsheetUrl ?? "") !== expectedUrl) throw new EnrollmentError(changedMessage);
  if (record.status === "locked") throw new EnrollmentError("Reopen this locked class before changing its enrolled students.");
  return record;
}

async function compare(record: ManagedClass, rows: readonly SheetRosterStudent[], transaction?: Prisma.TransactionClient) {
  const enrolled = record.students.map(({ student }) => student);
  const students = await getRosterDatabaseStudents(rows, enrolled, transaction);
  return compareClassRoster(rows, students, enrolled.map((student) => String(student.id)));
}

async function lockedComparison(tx: Prisma.TransactionClient, initial: ManagedClass, expectedUrl: string, rows: readonly SheetRosterStudent[]) {
  const id = initial.id;
  const locked = await tx.$queryRaw<Array<{ id: bigint }>>(Prisma.sql`SELECT "id" FROM "classes" WHERE "id" = ${id} FOR UPDATE`);
  if (locked.length !== 1) throw new EnrollmentError(changedMessage);
  const current = verifyClass(await tx.class.findFirst({
    where: { id, teacher: visibleClassTeacherWhere }, select: classSelection,
  }), expectedUrl);
  if (current.updatedAt.getTime() !== initial.updatedAt.getTime()) throw new EnrollmentError(changedMessage);
  return compare(current, rows, tx);
}

/** Read INPUT before the admission transaction, then lock and verify the class inside it. */
export async function prepareHistoricalEnrollment(form: FormData, studentNumber: string) {
  await requireSuperAdmin();
  const id = parseRecordId(readSingleFormValue(form, "classId"));
  const url = normalizeSpreadsheetUrl(readSingleFormValue(form, "expectedSpreadsheetUrl"));
  const rowNumber = Number(readSingleFormValue(form, "sheetRow"));
  if (!id || !url || !Number.isSafeInteger(rowNumber) || rowNumber < 1) throw new EnrollmentError(changedMessage);
  const where = { id, teacher: visibleClassTeacherWhere };
  const initial = verifyClass(await prisma.class.findFirst({ where, select: classSelection }), url);
  const roster = await getClassRoster(url);
  if (!roster.success) throw new EnrollmentError(roster.message);
  await requireSuperAdmin();
  return {
    id,
    async check(tx: Prisma.TransactionClient) {
      const result = await lockedComparison(tx, initial, url, roster.students);
      const row = result.rows.find((item) => item.rowNumber === rowNumber);
      if (!row || row.studentNumber !== studentNumber || !canAdmitRosterRow(row)) throw new EnrollmentError(changedMessage);
    },
  };
}

/** The page's comparison is only a hint. Authorize and verify a fresh roster before writing. */
export async function updateCrossMatchEnrollment(formData: FormData): Promise<CrossMatchEnrollmentResult> {
  await requireSuperAdmin();
  const classId = parseRecordId(readSingleFormValue(formData, "classId").trim());
  const studentId = parseRecordId(readSingleFormValue(formData, "studentId").trim());
  const operation = readSingleFormValue(formData, "operation").trim();
  const expectedUrl = normalizeSpreadsheetUrl(readSingleFormValue(formData, "expectedSpreadsheetUrl").trim());
  if (classId === null || studentId === null || !expectedUrl || operation !== "enroll" && operation !== "unenroll") {
    return { success: false, message: "Choose a valid class, student, and enrollment action." };
  }

  try {
    const initial = verifyClass(await prisma.class.findFirst({
      where: { id: classId, teacher: visibleClassTeacherWhere }, select: classSelection,
    }), expectedUrl);
    // Never keep a database transaction open while contacting Google.
    const roster = await getClassRoster(initial.spreadsheetUrl!);
    if (!roster.success) return { success: false, message: roster.message };
    const comparison = await compare(initial, roster.students);
    if (!eligible(comparison, operation, String(studentId))) {
      return { success: false, message: "This student is no longer eligible for that action. Refresh the cross-match to review the latest result." };
    }
    // The spreadsheet request may take time; revoked administrator access must not authorize a write.
    await requireSuperAdmin();
    await prisma.$transaction(async (transaction) => {
      // Repeat identity resolution inside the transaction: numbers or memberships can change while Google responds.
      const fresh = await lockedComparison(transaction, initial, expectedUrl, roster.students);
      if (!eligible(fresh, operation, String(studentId))) throw new EnrollmentError(changedMessage);
      if (operation === "enroll") {
        await transaction.classStudent.create({ data: { classId, studentId }, select: { studentId: true } });
      } else {
        const removed = await transaction.classStudent.deleteMany({ where: { classId, studentId } });
        if (removed.count !== 1) throw new EnrollmentError(changedMessage);
      }
      await transaction.class.update({ where: { id: classId }, data: { updatedAt: new Date() }, select: { id: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 15000 });
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (error instanceof EnrollmentError) return { success: false, message: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2003", "P2025", "P2034"].includes(error.code)) {
      return { success: false, message: changedMessage };
    }
    console.error("Failed to update cross-match enrollment.");
    return { success: false, message: "Unable to update class enrollment right now. Please refresh and try again." };
  }

  refreshClassPages(classId, "enrollment");
  revalidateTag(rosterCacheTag, { expire: 0 });
  return { success: true, message: operation === "enroll" ? "Student enrolled in this class." : "Student unenrolled from this class. Their student record was kept." };
}
