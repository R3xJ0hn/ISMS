import { requireAdmin } from "@/lib/auth";
import { Prisma } from "@/lib/generated/prisma/client";
import { classTeacherFilter } from "./options";
import { visibleClassTeacherWhere } from "@/lib/teachers/records";
import { prisma } from "@/lib/prisma";
import { isAcademicLevelAllowedForProgram } from "@/lib/academic-levels";
import { refreshClassPages } from "./cache";
import { parseClassForm, parseClassStatusForm, type ClassFormState, type ClassStatusFormState } from "./validation";

function missingClassError(): ClassFormState {
  return {
    success: false,
    message: "This class no longer exists.",
    fieldErrors: { classId: "Choose an existing class." },
  };
}

function missingTeacherError(): ClassFormState {
  return {
    success: false,
    message: "Choose a saved, non-resigned employee with the Teacher role.",
    fieldErrors: { teacherId: "This teacher employee is no longer available for class assignment." },
  };
}

function duplicateClassError(): ClassFormState {
  return {
    success: false,
    message: "This teacher already has this class assignment.",
    fieldErrors: {
      subjectId:
        "This subject, program, section, year level, school year, term and branch are already assigned to this teacher.",
    },
  };
}

function missingBranchError(): ClassFormState {
  return {
    success: false,
    message: "Choose an existing branch.",
    fieldErrors: { branchId: "This branch is no longer available." },
  };
}

function missingProgramError(): ClassFormState {
  return {
    success: false,
    message: "Choose a program offered by this branch.",
    fieldErrors: {
      programId: "This program is no longer offered by the selected branch.",
    },
  };
}

function missingSubjectError(): ClassFormState {
  return {
    success: false,
    message: "Choose a subject assigned to this program.",
    fieldErrors: {
      subjectId: "This subject is no longer assigned to the selected program.",
    },
  };
}

function saveClassError(error: unknown): ClassFormState {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const targets = Array.isArray(error.meta?.target)
        ? error.meta.target
        : [error.meta?.target];
      if (
        targets.some(
          (target) => typeof target === "string" && /class_?code/i.test(target),
        )
      ) {
        return {
          success: false,
          message:
            "The class reference could not be generated. Please try again.",
        };
      }
      return duplicateClassError();
    }
    if (error.code === "P2025") return missingClassError();
    if (error.code === "P2003")
      return {
        success: false,
        message:
          "The selected class assignment changed while saving. Check the teacher, branch, program and subject and try again.",
      };
    if (error.code === "P2034")
      return {
        success: false,
        message: "Classes changed while saving. Please try again.",
      };
  }
  console.error("Failed to save class.");
  return {
    success: false,
    message: "Unable to save the class. Please try again.",
  };
}

async function saveClass(
  formData: FormData,
  mode: "create" | "edit",
): Promise<ClassFormState> {
  const admin = await requireAdmin();
  const parsed = parseClassForm(formData, mode);
  if (!parsed.success) return parsed;

  const id = parsed.id;
  if (mode === "edit" && id === undefined) return missingClassError();
  if (parsed.data.status === "locked") return { success: false, message: "Save the class first, then lock and archive it from Manage Classes." };
  let savedId = id;
  let result: ClassFormState;
  try {
    result = await prisma.$transaction(
      async (transaction): Promise<ClassFormState> => {
        const existingAssignment =
          id === undefined
            ? null
            : await transaction.class.findUnique({
                where: { id, teacher: visibleClassTeacherWhere },
                select: { id: true, programId: true, academicTermId: true, spreadsheetUrl: true, status: true, archives: { take: 1, select: { id: true } } },
              });
        if (id !== undefined && !existingAssignment) return missingClassError();

        if (existingAssignment && (existingAssignment.status === "locked" || existingAssignment.archives.length)) {
          return { success: false, message: "The archived class and enrollment are protected. Use grade correction to revise grades." };
        }
        const academicTerm = await transaction.academicTerm.findUnique({
          where: { id: parsed.data.academicTermId },
          include: { periods: true },
        });
        if (!academicTerm || !academicTerm.periods.length)
          return {
            success: false,
            message: "Choose a saved academic term with grading periods.",
            fieldErrors: {
              term: "This term is no longer available or has no periods.",
            },
          };
        // Activation uses the same employee lock, keeping the profile stable in either order.
        const locked = await transaction.$queryRaw<Array<{ id: bigint }>>(
          Prisma.sql`SELECT "id" FROM "employees" WHERE "id" = ${parsed.data.teacherId} FOR UPDATE`,
        );
        if (locked.length !== 1) return missingTeacherError();
        const teacher = await transaction.employee.findFirst({
          where: {
            id: parsed.data.teacherId,
            ...await classTeacherFilter(admin, transaction),
          },
          select: { id: true },
        });
        if (!teacher) return missingTeacherError();
        const branch = await transaction.branch.findUnique({
          where: { id: parsed.data.branchId },
          select: { id: true },
        });
        if (!branch) return missingBranchError();
        const branchProgram = await transaction.branchProgram.findUnique({
          where: {
            branchId_programId: {
              branchId: parsed.data.branchId,
              programId: parsed.data.programId,
            },
          },
          select: {
            program: { select: { programType: true, academicSchemeId: true } },
          },
        });
        if (!branchProgram) return missingProgramError();
        if (
          branchProgram.program.academicSchemeId !== academicTerm.schemeId &&
          !(
            existingAssignment?.programId === parsed.data.programId &&
            existingAssignment.academicTermId === parsed.data.academicTermId
          )
        )
          return {
            success: false,
            message: "Choose a term from the program's academic scheme.",
            fieldErrors: {
              term: "The term does not belong to the program's current scheme.",
            },
          };
        if (
          !isAcademicLevelAllowedForProgram(
            branchProgram.program.programType,
            parsed.data.yearLevel,
          )
        )
          return {
            success: false,
            message: "Choose a year level for the selected program.",
            fieldErrors: {
              yearLevel:
                "This year level is not available for the selected program.",
            },
          };
        const programSubject = await transaction.programSubject.findUnique({
          where: {
            programId_subjectId: {
              programId: parsed.data.programId,
              subjectId: parsed.data.subjectId,
            },
          },
          select: { subject: { select: { name: true } } },
        });
        if (!programSubject) return missingSubjectError();
        if (
          parsed.studentIds?.length &&
          (await transaction.student.count({
            where: { id: { in: parsed.studentIds } },
          })) !== parsed.studentIds.length
        ) {
          return {
            success: false,
            message: "Choose existing student records.",
            fieldErrors: {
              studentIds:
                "One or more selected students are no longer available.",
            },
          };
        }

        const duplicate = await transaction.class.findFirst({
          where: {
            ...(id === undefined ? {} : { id: { not: id } }),
            teacherId: parsed.data.teacherId,
            schoolYear: parsed.data.schoolYear,
            academicTermId: parsed.data.academicTermId,
            sectionName: parsed.data.sectionName,
            yearLevel: parsed.data.yearLevel,
            programId: parsed.data.programId,
            subjectId: parsed.data.subjectId,
            branchId: parsed.data.branchId,
          },
          select: { id: true },
        });
        if (duplicate) return duplicateClassError();

        const previous = existingAssignment;
        if (
          previous &&
          previous.academicTermId !== parsed.data.academicTermId &&
          previous.spreadsheetUrl
        )
          return {
            success: false,
            message:
              "Remove the spreadsheet link before changing the term for this class. Its grade layout belongs to the current calendar.",
            fieldErrors: {
              term: "Disconnect the existing spreadsheet before changing terms.",
            },
          };
        // This creates a class owner, not a login account. Never overwrite an existing link.
        await transaction.teacher.upsert({
          where: { employeeId: teacher.id },
          create: { employeeId: teacher.id, userId: null },
          update: {},
          select: { employeeId: true },
        });
        const data = {
          ...parsed.data,
          subjectName: programSubject.subject.name,
        };
        if (id === undefined) {
          const created = await transaction.class.create({
            data,
            select: { id: true },
          });
          savedId = created.id;
        } else {
          await transaction.class.update({
            where: { id },
            data,
            select: { id: true },
          });
        }
        const classId = savedId;
        if (
          classId !== undefined &&
          (!previous || previous.academicTermId !== parsed.data.academicTermId)
        ) {
          await transaction.classGradingPeriod.deleteMany({
            where: { classId },
          });
          await transaction.classGradingPeriod.createMany({
            data: academicTerm.periods.map((period) => ({
              classId,
              gradingPeriodId: period.id,
              visible: true,
            })),
          });
        }
        if (classId !== undefined && parsed.studentIds !== undefined) {
          if (id !== undefined)
            await transaction.classStudent.deleteMany({ where: { classId } });
          if (parsed.studentIds.length)
            await transaction.classStudent.createMany({
              data: parsed.studentIds.map((studentId) => ({
                classId,
                studentId,
              })),
            });
        }
        return {
          success: true,
          message:
            mode === "create"
              ? "Class created successfully."
              : "Class updated successfully.",
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    return saveClassError(error);
  }

  if (result.success && savedId !== undefined) refreshClassPages(savedId, "class");
  return result;
}

export async function createClass(
  _previousState: ClassFormState,
  formData: FormData,
): Promise<ClassFormState> {
  return saveClass(formData, "create");
}

export async function updateClass(
  _previousState: ClassFormState,
  formData: FormData,
): Promise<ClassFormState> {
  return saveClass(formData, "edit");
}

export async function updateClassStatus(formData: FormData): Promise<ClassStatusFormState> {
  await requireAdmin();
  const parsed = parseClassStatusForm(formData);
  if (!parsed.success) return parsed;

  if (parsed.status === "locked" || parsed.expectedStatus === "locked") {
    return { success: false, message: "Use the grade archive dialog to lock or reopen a class." };
  }
  try {
    const updated = await prisma.class.updateMany({
      where: { id: parsed.id, status: parsed.expectedStatus, archives: { none: {} }, teacher: visibleClassTeacherWhere },
      data: { status: parsed.status },
    });
    if (updated.count !== 1) {
      return { success: false, message: "This class changed or is no longer available. Refresh the page and try again." };
    }
  } catch {
    console.error("Failed to update class status.");
    return { success: false, message: "Unable to update the class status. Please try again." };
  }

  refreshClassPages(parsed.id, "class");
  return { success: true, message: "Class status updated.", status: parsed.status };
}
