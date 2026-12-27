import { guardianLinkSelect, lastSchoolSelect } from "./records";
import { randomUUID } from "node:crypto";

import { revalidatePath, revalidateTag } from "next/cache";
import * as XLSX from "xlsx";

import { getAcademicLevelOption, isAcademicLevelAllowedForProgram } from "@/lib/academic-levels";
import { EnrollmentError, prepareHistoricalEnrollment } from "@/lib/classes/roster-actions";
import { refreshClassPages, rosterCacheTag } from "@/lib/classes/cache";
import { requireAdmin } from "@/lib/auth";
import {
  ApplicantType,
  ApplicationStatus,
  type ApplicantType as ApplicantTypeValue,
  CivilStatus,
  Gender,
  SchoolType,
  StudentStatus,
  UserRole,
} from "@/lib/generated/prisma/enums";
import { Prisma } from "@/lib/generated/prisma/client";
import { parseDateInput, validateEmail, validatePhone, validateSchoolYear } from "@/lib/validation";
import { addressDataFromProfile, guardianDataFromProfile, lastSchoolFieldsFromRecord, normalizeStudentUpdateInput, studentDataFromProfile, studentUpdateFields } from "./student-fields";
import { saveStudentAddress, saveStudentGuardian } from "./student-relations";
import { hasCompleteLastSchoolIdentity } from "./last-school-identity";
import { resolveLastSchool, runLastSchoolTransaction } from "./last-school-store";
import { prisma } from "@/lib/prisma";
import { cleanupProfileImage, prepareProfileImage } from "@/lib/users/profile-image";
import { getUserForProfile, ProfileIdentityError, type UserIdentity } from "@/lib/users/profiles";
import { capitalizeInputText, normalizeEmail, normalizeHeader, nullableInputText, sanitizeInputText, enumIncludes, parseId, parseRecordId, readFormFields, readFormText, formatDateInput, literalInsensitiveEquality } from "@/lib/utils";

export type AddAdmittedStudentState = {
  success: boolean;
  message: string;
  fieldErrors?: { image?: string };
};

export type EditAdmittedStudentState = AddAdmittedStudentState;
export type BulkAdmitStudentsState = AddAdmittedStudentState;
export type UpdateApplicationStatusState = {
  success: boolean;
  message: string;
  status: string;
};
type ApplicationStatusValue =
  (typeof ApplicationStatus)[keyof typeof ApplicationStatus];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 1000;
const initialState = {
  success: false,
  message: "",
} satisfies AddAdmittedStudentState;

class StudentAccountEditError extends Error {}

function newStudentStatus(form: FormData) {
  const type = readFormText(form, "recordType") || "regular";
  const status = readFormText(form, "studentStatus");
  if (type === "regular" && !status) return StudentStatus.Active;
  return type === "historical" && enumIncludes(StudentStatus, status) && status !== "Active" ? status : null;
}

async function checkHistoricalEmails(tx: Prisma.TransactionClient, emails: string[]) {
  if (!emails.length) return;
  const where = { email: { in: emails, mode: "insensitive" as const } };
  if (await tx.user.findFirst({ where, select: { id: true } }) || await tx.student.findFirst({ where, select: { id: true } })) {
    throw new StudentAccountEditError("An email already belongs to a student or portal account. Check the existing record first.");
  }
}

/** Student accounts are email-linked: move the existing student account without taking over another record. */
async function syncStudentAccountEmail(transaction: Prisma.TransactionClient, studentId: bigint, previousEmail: string | null, email: string) {
  const previous = normalizeEmail(previousEmail ?? "");
  if (!previous && !email) return { emailChanged: false, accountId: null };
  const [duplicateStudent, accounts] = await Promise.all([
    transaction.student.findFirst({
      where: { email: literalInsensitiveEquality(email), NOT: { id: studentId } }, select: { id: true },
    }),
    previous ? transaction.user.findMany({
      where: { email: literalInsensitiveEquality(previous) }, take: 2,
      select: { id: true, email: true, role: true, sessionVersion: true },
    }) : [],
  ]);
  if (duplicateStudent) throw new StudentAccountEditError("Another student already uses this email address. Choose a different email.");
  if (accounts.length > 1 || (accounts[0] && accounts[0].role !== UserRole.student)) {
    throw new StudentAccountEditError("The student's email is linked to conflicting portal records. Resolve the account conflict before saving.");
  }
  const account = accounts[0];
  if (!email) {
    if (account) throw new StudentAccountEditError("Keep the email linked to the existing student account.");
    return { emailChanged: false, accountId: null };
  }
  if (account) {
    const students = await transaction.student.findMany({
      where: { email: literalInsensitiveEquality(previous) }, take: 2, select: { id: true },
    });
    if (students.length !== 1 || students[0].id !== studentId) {
      throw new StudentAccountEditError("The student's email is linked to conflicting portal records. Resolve the account conflict before saving.");
    }
  }
  const duplicateAccount = await transaction.user.findFirst({
    where: { email: literalInsensitiveEquality(email), ...(account ? { NOT: { id: account.id } } : {}) },
    select: { id: true },
  });
  if (duplicateAccount) throw new StudentAccountEditError("Another portal account already uses this email address. Choose a different email.");
  if (!account || previous === email) return { emailChanged: false, accountId: account?.id ?? null };

  const updated = await transaction.user.updateMany({
    where: { id: account.id, email: account.email, role: UserRole.student, sessionVersion: account.sessionVersion },
    data: { email, emailVerified: false, sessionVersion: { increment: 1 } },
  });
  if (updated.count !== 1) throw new StudentAccountEditError("The student's account changed. Reload the page and try again.");
  await transaction.verificationToken.deleteMany({ where: { userId: account.id } });
  return { emailChanged: true, accountId: account.id };
}

function getAdminProgramSelection(branchId: bigint, programId: bigint) {
  return Promise.all([
    prisma.branch.findUnique({ where: { id: branchId }, select: { id: true } }),
    prisma.program.findUnique({ where: { id: programId }, select: { id: true, programType: true } }),
  ]);
}

async function validateProgramSelection(
  branchId: bigint,
  programId: bigint,
  level: ReturnType<typeof getAcademicLevelOption>,
  missingMessage = "Select a valid branch, program, and academic level.",
) {
  const [branch, program] = await getAdminProgramSelection(branchId, programId);
  if (!branch || !program) return { success: false as const, message: missingMessage };
  if (level && !isAcademicLevelAllowedForProgram(program.programType, level.value)) {
    return { success: false as const, message: "Select an academic level that matches the program type." };
  }
  return { success: true as const, branch, program };
}

function readRowText(row: unknown[], columnIndex: number | undefined) {
  if (columnIndex === undefined) {
    return "";
  }

  const value = row[columnIndex];

  if (value instanceof Date) {
    return formatDateInput(value);
  }

  return sanitizeInputText(String(value ?? ""));
}

function parseExcelDate(value: unknown) {
  if (value instanceof Date) {
    return parseDateInput(formatDateInput(value));
  }

  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);

    if (!parsed) {
      return null;
    }

    return parseDateInput(
      `${parsed.y.toString().padStart(4, "0")}-${parsed.m
        .toString()
        .padStart(2, "0")}-${parsed.d.toString().padStart(2, "0")}`
    );
  }

  const text = sanitizeInputText(String(value ?? ""));

  if (!text) {
    return null;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);

  if (isoMatch) {
    return parseDateInput(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`);
  }

  const slashMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(text);

  if (!slashMatch) {
    return parseDateInput(text);
  }

  const month = Number.parseInt(slashMatch[1], 10);
  const day = Number.parseInt(slashMatch[2], 10);
  const yearText = slashMatch[3];

  const year =
    yearText.length === 2
      ? 2000 + Number.parseInt(yearText, 10)
      : Number.parseInt(yearText, 10);

  return parseDateInput(
    `${year.toString().padStart(4, "0")}-${month
      .toString()
      .padStart(2, "0")}-${day.toString().padStart(2, "0")}`
  );
}

function getStudentUniqueConstraintMessage(error: unknown) {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return null;
  }

  const target = Array.isArray(error.meta?.target)
    ? error.meta.target.map(String)
    : [String(error.meta?.target ?? "")];

  if (
    target.some((field) =>
      ["student_number", "studentNumber"].some((name) => field.includes(name))
    )
  ) {
    return "A student with that student number already exists.";
  }

  if (target.some((field) => field.includes("email"))) {
    return "A student with that email already exists.";
  }

  return "A student with that student number or email already exists.";
}

function studentSaveFailure(error: unknown, action: "add" | "update") {
  if (error instanceof StudentAccountEditError || error instanceof ProfileIdentityError || error instanceof EnrollmentError) {
    return { success: false as const, message: error.message };
  }
  const message = getStudentUniqueConstraintMessage(error);
  if (message) return { success: false as const, message };
  console.error(`Failed to ${action} admitted student.`, error);
  return { success: false as const, message: `We could not ${action} the student right now.` };
}

function parseGender(value: string) {
  const normalized = value.trim().toLowerCase();

  if (normalized === "male" || normalized === "m") {
    return Gender.Male;
  }

  if (normalized === "female" || normalized === "f") {
    return Gender.Female;
  }

  return null;
}

function findColumn(headers: string[], aliases: string[]) {
  return headers.findIndex((header) => aliases.includes(header));
}

async function requireVerifiedAdmissionSchool(client: Pick<Prisma.TransactionClient, "lastSchool">, id: bigint) {
  const school = await client.lastSchool.findUnique({
    where: { id },
    select: { ...lastSchoolSelect, id: true },
  });
  if (!school || school.verificationStatus !== "verified" || !hasCompleteLastSchoolIdentity(school)) {
    throw new StudentAccountEditError("This saved school is unavailable. Select a verified school and try again.");
  }
  return school.id;
}

export async function addAdmittedStudentAction(
  previousState: AddAdmittedStudentState = initialState,
  formData: FormData
): Promise<AddAdmittedStudentState> {
  void previousState;

  await requireAdmin();

  const studentStatus = newStudentStatus(formData);
  if (!studentStatus) return { success: false, message: "Choose a valid record type and student status." };
  const historical = studentStatus !== "Active";
  const studentNumber = sanitizeInputText(readFormText(formData, "studentNumber"));
  const email = normalizeEmail(readFormText(formData, "email"));
  const firstName = capitalizeInputText(readFormText(formData, "firstName"));
  const lastName = capitalizeInputText(readFormText(formData, "lastName"));
  const birthInput = readFormText(formData, "birthDate");
  const birthDate = parseDateInput(birthInput);
  const gender = readFormText(formData, "gender");
  const birthplace = capitalizeInputText(readFormText(formData, "birthplace"));
  const phone = sanitizeInputText(readFormText(formData, "phone"));
  const applicantType = historical ? ApplicantType.existing : readFormText(formData, "applicantType");
  const branchId = parseId(readFormText(formData, "branchId"));
  const programId = parseId(readFormText(formData, "programId"));
  const academicLevel = getAcademicLevelOption(readFormText(formData, "academicLevel"));
  const selectedSchoolInput = readFormText(formData, "lastSchoolRecordId");
  const selectedSchoolId = selectedSchoolInput ? parseRecordId(selectedSchoolInput, { canonical: true, maxDigits: 19 }) : null;
  if (selectedSchoolInput && selectedSchoolId === null) return { success: false, message: "Select a valid saved school." };

  if (
    !studentNumber ||
    !firstName ||
    !lastName ||
    (!historical && (!email || !birthDate || !gender || !birthplace || !phone)) ||
    !applicantType ||
    !branchId ||
    !programId ||
    !academicLevel
  ) {
    return {
      success: false,
      message: "Complete all fields before adding the student.",
    };
  }

  if (
    !enumIncludes(ApplicantType, applicantType) ||
    (birthInput && !birthDate) ||
    (gender && !enumIncludes(Gender, gender)) ||
    (email && !validateEmail(email)) ||
    (phone && !validatePhone(phone))
  ) {
    return {
      success: false,
      message: "Complete all fields with valid information.",
    };
  }

  const selection = await validateProgramSelection(branchId, programId, academicLevel,
    "Set up at least one branch and program before adding admitted students.");
  if (!selection.success) return selection;
  const { branch, program } = selection;

  if (selectedSchoolId !== null) {
    try {
      await requireVerifiedAdmissionSchool(prisma, selectedSchoolId);
    } catch (error) {
      return { success: false, message: error instanceof StudentAccountEditError ? error.message : "Unable to load the saved school. Please try again." };
    }
  }

  let enrollment: Awaited<ReturnType<typeof prepareHistoricalEnrollment>> | undefined;
  if (formData.get("intent") === "saveAndEnroll") {
    if (!historical) return { success: false, message: "Only historical records can be saved and enrolled together." };
    try {
      enrollment = await prepareHistoricalEnrollment(formData, studentNumber);
    } catch (error) {
      if (error instanceof EnrollmentError) return { success: false, message: error.message };
      throw error;
    }
  }
  const image = await prepareProfileImage(formData, `student:${randomUUID()}`);
  if (!image.success) return image;

  try {
    await runLastSchoolTransaction(async (transaction) => {
      await enrollment?.check(transaction);
      if (historical && email) await checkHistoricalEmails(transaction, [email]);
      const lastSchoolId = selectedSchoolId === null ? null : await requireVerifiedAdmissionSchool(transaction, selectedSchoolId);
      const student = await transaction.student.create({
        data: {
          studentNumber,
          email: email || null,
          studentStatus,
          firstName,
          lastName,
          middleName: capitalizeInputText(readFormText(formData, "middleName")) || null,
          suffix: nullableInputText(capitalizeInputText(readFormText(formData, "suffix"))),
          birthDate,
          gender: gender ? gender as Gender : null,
          civilStatus: null,
          citizenship: null,
          birthplace: birthplace || null,
          phone: phone || null,
          ...(image.change ? { userImage: image.change.value } : {}),
        },
        select: {
          id: true,
        },
      });

      if (image.change && !historical) {
        const account = await getUserForProfile(transaction, { kind: "student", id: student.id });
        if (account) {
          const updated = await transaction.user.updateMany({
            where: { id: account.id, email: account.email, role: UserRole.student },
            data: { userImage: image.change.value },
          });
          if (updated.count !== 1) throw new StudentAccountEditError("The student's account changed. Reload the page and try again.");
        }
      }

      await transaction.admissionApplication.create({
        data: {
          studentId: student.id,
          applicantType: applicantType as ApplicantTypeValue,
          applicationStatus: historical ? ApplicationStatus.approved : ApplicationStatus.draft,
          branchId: branch.id,
          programType: program.programType,
          programId: program.id,
          academicLevel: academicLevel.value,
          ...(lastSchoolId !== null ? { lastSchoolId } : {}),
          remarks: historical ? "Historical student record." : "Manually admitted by admin.",
          submittedAt: null,
        },
      });
      if (enrollment) {
        await transaction.classStudent.create({ data: { classId: enrollment.id, studentId: student.id } });
        await transaction.class.update({ where: { id: enrollment.id }, data: { updatedAt: new Date() } });
      }
    });
  } catch (error) {
    await cleanupProfileImage(image.change);
    return studentSaveFailure(error, "add");
  }

  revalidatePath("/portal/admission");
  revalidatePath("/portal/users");
  revalidatePath("/portal/students");
  revalidatePath("/portal/dashboard");
  if (enrollment) refreshClassPages(enrollment.id, "enrollment");
  revalidateTag(rosterCacheTag, { expire: 0 });
  if (selectedSchoolId !== null) {
    revalidatePath("/portal/last-schools");
    revalidatePath("/portal/last-schools/[schoolId]/students", "page");
  }
  if (image.change) revalidatePath("/portal", "layout");

  return {
    success: true,
    message: enrollment ? "Historical student saved and enrolled in the class." : historical ? "Historical student saved in Manage Students." : "Student added to admitted list.",
  };
}

export async function bulkAdmitStudentsAction(
  previousState: BulkAdmitStudentsState = initialState,
  formData: FormData
): Promise<BulkAdmitStudentsState> {
  void previousState;

  await requireAdmin();

  const studentStatus = newStudentStatus(formData);
  if (!studentStatus) return { success: false, message: "Choose a valid record type and student status." };
  const historical = studentStatus !== "Active";
  const applicantType = historical ? ApplicantType.existing : readFormText(formData, "applicantType");
  const branchId = parseId(readFormText(formData, "branchId"));
  const programId = parseId(readFormText(formData, "programId"));
  const academicLevel = getAcademicLevelOption(readFormText(formData, "academicLevel"));
  const file = formData.get("studentsFile");

  if (
    !applicantType ||
    !branchId ||
    !programId ||
    !academicLevel ||
    !(file instanceof File) ||
    file.size === 0
  ) {
    return {
      success: false,
      message: "Select applicant/program details and upload an Excel file.",
    };
  }

  if (!enumIncludes(ApplicantType, applicantType)) {
    return {
      success: false,
      message: "Select a valid applicant type.",
    };
  }

  const selection = await validateProgramSelection(branchId, programId, academicLevel);
  if (!selection.success) return selection;
  const { branch, program } = selection;

  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      success: false,
      message: "Upload a file up to 5 MB.",
    };
  }

  let rows: unknown[][];

  try {
    const workbook = XLSX.read(await file.arrayBuffer(), {
      cellDates: false,
      raw: true,
      type: "array",
    });
    const firstSheet = workbook.SheetNames[0];

    if (!firstSheet) {
      return {
        success: false,
        message: "The uploaded workbook does not contain any sheets.",
      };
    }

    const sheet = workbook.Sheets[firstSheet];
    const range = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]) : null;
    const rowCount = range ? range.e.r - range.s.r + 1 : 0;

    if (rowCount > MAX_IMPORT_ROWS) {
      return {
        success: false,
        message: `Upload up to ${MAX_IMPORT_ROWS} rows.`,
      };
    }

    rows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: true,
      defval: "",
    }) as unknown[][];
  } catch {
    return {
      success: false,
      message: "We could not read the uploaded Excel file.",
    };
  }

  const headerRowIndex = rows.findIndex((row) =>
    row.some((cell) => normalizeHeader(cell) === "studentnumber")
  );

  if (headerRowIndex < 0) {
    return {
      success: false,
      message:
        "Add Student Number to the header row of the first worksheet.",
    };
  }

  const headers = rows[headerRowIndex].map(normalizeHeader);
  const columns = {
    studentNumber: findColumn(headers, ["studentnumber", "studentno", "studentid"]),
    email: findColumn(headers, ["emailaddress", "studentemail", "email"]),
    firstName: findColumn(headers, ["firstname", "givenname"]),
    lastName: findColumn(headers, ["lastname", "surname", "familyname"]),
    birthDate: findColumn(headers, ["birthdate", "dateofbirth", "birthday"]),
    gender: findColumn(headers, ["gender", "sex"]),
    middleName: findColumn(headers, ["middlename"]),
    suffix: findColumn(headers, ["suffix"]),
    status: findColumn(headers, ["studentstatus", "status"]),
  };

  if (
    columns.studentNumber < 0 ||
    (!historical && columns.email < 0) ||
    columns.firstName < 0 ||
    columns.lastName < 0 ||
    (!historical && columns.birthDate < 0)
  ) {
    return {
      success: false,
      message:
        historical ? "Include Student Number, First Name, and Last Name columns."
          : "The file must include Student Number, Email Address, First Name, Last Name, and Birth date columns.",
    };
  }

  const errors: string[] = [];
  const parsedStudents = rows
    .slice(headerRowIndex + 1)
    .map((row, index) => {
      const rowNumber = headerRowIndex + index + 2;
      const studentNumber = readRowText(row, columns.studentNumber);
      const email = normalizeEmail(readRowText(row, columns.email));
      const firstName = capitalizeInputText(readRowText(row, columns.firstName));
      const lastName = capitalizeInputText(readRowText(row, columns.lastName));
      const birthDate = parseExcelDate(row[columns.birthDate]);
      const statusText = historical ? readRowText(row, columns.status) : "";
      const status = statusText ? Object.values(StudentStatus).find((value) => value.toLowerCase() === statusText.toLowerCase()) : studentStatus;
      const genderText = readRowText(row, columns.gender);
      const gender = genderText ? parseGender(genderText) : null;

      if (row.every((value) => !String(value ?? "").trim())) {
        return null;
      }

      if (!studentNumber || !firstName || !lastName || (!historical && (!email || !birthDate))) {
        errors.push(`Row ${rowNumber}: complete all required student columns.`);
      } else if (!status || (historical && status === "Active")) {
        errors.push(`Row ${rowNumber}: select Graduated, Withdrawn, Transferred or Inactive.`);
      } else if (readRowText(row, columns.birthDate) && !birthDate) {
        errors.push(`Row ${rowNumber}: enter a valid birth date.`);
      } else if (email && !validateEmail(email)) {
        errors.push(`Row ${rowNumber}: enter a valid email address.`);
      } else if (genderText && !gender) {
        errors.push(`Row ${rowNumber}: enter Male or Female for gender.`);
      }

      return {
        rowNumber,
        studentNumber,
        studentStatus: status ?? studentStatus,
        middleName: capitalizeInputText(readRowText(row, columns.middleName)) || null,
        suffix: nullableInputText(capitalizeInputText(readRowText(row, columns.suffix))),
        email,
        firstName,
        lastName,
        birthDate,
        gender,
      };
    })
    .filter((row) => row !== null);

  if (parsedStudents.length === 0) {
    return {
      success: false,
      message: "The uploaded file does not contain any student rows.",
    };
  }

  const studentNumbers = new Set<string>();
  const emails = new Set<string>();

  for (const student of parsedStudents) {
    if (studentNumbers.has(student.studentNumber)) {
      errors.push(`Row ${student.rowNumber}: duplicate student number in file.`);
    }

    if (student.email && emails.has(student.email)) {
      errors.push(`Row ${student.rowNumber}: duplicate email in file.`);
    }

    studentNumbers.add(student.studentNumber);
    if (student.email) emails.add(student.email);
  }

  if (errors.length === 0) {
    const existingStudents = await prisma.student.findMany({
      where: {
        OR: [
          {
            studentNumber: {
              in: [...studentNumbers],
            },
          },
          {
            email: {
              in: [...emails],
            },
          },
        ],
      },
      select: {
        studentNumber: true,
        email: true,
      },
    });

    for (const existingStudent of existingStudents) {
      if (existingStudent.studentNumber) {
        errors.push(
          `Student number ${existingStudent.studentNumber} already exists.`
        );
      } else {
        errors.push(`Email ${existingStudent.email} already exists.`);
      }
    }
  }

  if (errors.length > 0) {
    return {
      success: false,
      message: errors.slice(0, 5).join(" "),
    };
  }

  try {
    await prisma.$transaction(async (transaction) => {
      if (historical) await checkHistoricalEmails(transaction, [...emails]);
      const students = await transaction.student.createManyAndReturn({
        data: parsedStudents.map((studentRow) => {
          if (!historical && !studentRow.birthDate) {
            throw new Error(`Row ${studentRow.rowNumber} is missing a birth date.`);
          }

          return {
            studentNumber: studentRow.studentNumber,
            email: studentRow.email || null,
            studentStatus: studentRow.studentStatus,
            middleName: studentRow.middleName,
            suffix: studentRow.suffix,
            firstName: studentRow.firstName,
            lastName: studentRow.lastName,
            birthDate: studentRow.birthDate,
            gender: studentRow.gender,
            civilStatus: null,
            citizenship: null,
            birthplace: null,
            phone: null,
          };
        }),
        select: {
          id: true,
          studentNumber: true,
        },
      });
      const studentsByNumber = new Map(
        students.map((student) => [student.studentNumber, student.id])
      );

      await transaction.admissionApplication.createMany({
        data: parsedStudents.map((studentRow) => {
          const studentId = studentsByNumber.get(studentRow.studentNumber);

          if (!studentId) {
            throw new Error(
              `Could not create application for row ${studentRow.rowNumber}.`
            );
          }

          return {
            studentId,
            applicantType: applicantType as ApplicantTypeValue,
            applicationStatus: historical ? ApplicationStatus.approved : ApplicationStatus.draft,
            branchId: branch.id,
            programType: program.programType,
            programId: program.id,
            academicLevel: academicLevel.value,
            remarks: historical ? "Historical student import." : capitalizeInputText(`Bulk admitted from ${file.name}.`),
            submittedAt: null,
          };
        }),
      });
    }, {
      timeout: 20_000,
    });
  } catch (error) {
    if (error instanceof StudentAccountEditError) return { success: false, message: error.message };
    const message = getStudentUniqueConstraintMessage(error);

    if (message) {
      const target = error instanceof Prisma.PrismaClientKnownRequestError
        ? Array.isArray(error.meta?.target)
          ? error.meta.target.map(String)
          : [String(error.meta?.target ?? "")]
        : [];
      const conflictValues = target.some((field) =>
        ["student_number", "studentNumber"].some((name) => field.includes(name))
      )
        ? [...studentNumbers].slice(0, 5).join(", ")
        : [...emails].slice(0, 5).join(", ");

      return {
        success: false,
        message: `${message} Check these values: ${conflictValues}.`,
      };
    }

    console.error("Failed to bulk admit students:", error);

    return {
      success: false,
      message:
        "We could not import the students. Check the file for duplicate or invalid rows and try again.",
    };
  }

  revalidatePath("/portal/admission");
  revalidatePath("/portal/students");
  revalidatePath("/portal/dashboard");
  revalidateTag(rosterCacheTag, { expire: 0 });

  return {
    success: true,
    message: `Imported ${parsedStudents.length} ${historical ? "historical" : "admitted"} student${
      parsedStudents.length === 1 ? "" : "s"
    }.`,
  };
}

export async function updateApplicationStatusAction(
  previousState: UpdateApplicationStatusState,
  formData: FormData
): Promise<UpdateApplicationStatusState> {
  await requireAdmin();

  const applicationId = parseId(readFormText(formData, "applicationId"));
  const status = readFormText(formData, "applicationStatus");

  if (
    !applicationId ||
    !Object.values(ApplicationStatus).includes(status as ApplicationStatusValue) ||
    status === ApplicationStatus.draft
  ) {
    return {
      success: false,
      message: "Select a valid application status.",
      status: previousState.status,
    };
  }

  const application = await prisma.admissionApplication.findUnique({
    where: {
      id: applicationId,
      student: { studentStatus: "Active" },
    },
    select: {
      applicationStatus: true,
      submittedAt: true,
    },
  });

  if (!application || application.applicationStatus === ApplicationStatus.draft || application.applicationStatus === ApplicationStatus.approved) {
    return {
      success: false,
      message: "Only pending admission decisions can be changed from this table.",
      status: application?.applicationStatus ?? previousState.status,
    };
  }

  await prisma.admissionApplication.update({
    where: {
      id: applicationId,
    },
    data: {
      applicationStatus: status as ApplicationStatusValue,
      submittedAt: application.submittedAt ?? new Date(),
    },
  });

  revalidatePath("/portal/admission");

  return {
    success: true,
    message: "Application status updated.",
    status: status as ApplicationStatusValue,
  };
}

export async function editAdmittedStudentAction(
  previousState: EditAdmittedStudentState = initialState,
  formData: FormData
): Promise<EditAdmittedStudentState> {
  return saveStudentDetails(previousState, formData, false);
}

/** Manage Students edits stay scoped to an approved admission, including at save time. */
export async function editManagedStudentAction(
  previousState: EditAdmittedStudentState = initialState,
  formData: FormData
): Promise<EditAdmittedStudentState> {
  return saveStudentDetails(previousState, formData, true);
}

async function saveStudentDetails(
  previousState: EditAdmittedStudentState,
  formData: FormData,
  approvedOnly: boolean
): Promise<EditAdmittedStudentState> {
  void previousState;

  await requireAdmin();

  const intents = formData.getAll("intent");
  const intent = intents.length === 0 ? "save" : intents[0];
  if (intents.length > 1 || typeof intent !== "string" || (intent !== "save" && intent !== "saveAndApprove")) {
    return { success: false, message: "Choose Save Changes or Save and approve." };
  }
  const statusInput = approvedOnly ? readFormText(formData, "studentStatus") : "";
  if (statusInput && !enumIncludes(StudentStatus, statusInput)) return { success: false, message: "Choose a valid student status." };
  const targetStatus = enumIncludes(StudentStatus, statusInput) ? statusInput : null;
  const historical = targetStatus !== null && targetStatus !== "Active";
  const requireComplete = approvedOnly && !historical;
  const approveAdmission = intent === "saveAndApprove";
  if (approvedOnly && approveAdmission) return { success: false, message: "Approve admissions from the Admissions edit page." };

  const studentId = parseRecordId(readFormText(formData, "studentId"));
  const applicationId = parseRecordId(readFormText(formData, "applicationId"));
  const applicantType = readFormText(formData, "applicantType");
  const branchInput = readFormText(formData, "branchId");
  const programInput = readFormText(formData, "programId");
  const academicLevelInput = readFormText(formData, "academicLevel");
  const branchId = parseRecordId(branchInput);
  const programId = parseRecordId(programInput);
  const academicLevel = getAcademicLevelOption(academicLevelInput);
  const studentNumber = sanitizeInputText(readFormText(formData, "studentNumber"));
  let profile = normalizeStudentUpdateInput(readFormFields(formData, studentUpdateFields));
  const selectedSchoolInput = readFormText(formData, "lastSchoolRecordId");
  const selectedSchoolId = selectedSchoolInput ? parseRecordId(selectedSchoolInput, { canonical: true, maxDigits: 19 }) : null;
  if (selectedSchoolInput && selectedSchoolId === null) return { success: false, message: "Select a valid saved school." };
  if (selectedSchoolId !== null) {
    if (!studentId || !applicationId) return { success: false, message: "Student admission record not found. Reload the page and try again." };
    try {
      const school = await prisma.lastSchool.findUnique({
        where: { id: selectedSchoolId },
        select: lastSchoolSelect,
      });
      if (!school || school.verificationStatus !== "verified" || !hasCompleteLastSchoolIdentity(school)) {
        return { success: false, message: "This saved school is unavailable. Reload the page and select a verified school." };
      }
      profile = { ...profile, ...lastSchoolFieldsFromRecord(school) };
    } catch {
      return { success: false, message: "Unable to load the saved school. Please try again." };
    }
  }
  const {
    firstName, lastName, gender, civilStatus, birthplace, email, phone,
    addressBarangay, addressCity, addressProvince,
    guardianFirstName, guardianLastName, guardianRelationship, guardianContactNumber,
    lastSchoolName, lastSchoolType, lastSchoolBarangay, lastSchoolCity, lastSchoolProvince,
    lastSchoolYear, lastSchoolYearLevel, lastSchoolGraduationDate,
  } = profile;
  const birthDate = parseDateInput(profile.birthDate);
  const parsedLastSchoolGraduationDate = lastSchoolGraduationDate
    ? parseDateInput(lastSchoolGraduationDate)
    : null;

  if (historical && (!studentNumber || !firstName || !lastName || !branchId || !programId || !academicLevel)) {
    return { success: false, message: "Enter the student number, first and last name, branch, program and academic level." };
  }
  if (!studentId || !applicationId || (requireComplete && (
    !branchId ||
    !programId ||
    !academicLevel ||
    !applicantType ||
    !studentNumber ||
    !email ||
    !firstName ||
    !lastName ||
    !birthDate ||
    !gender ||
    !birthplace ||
    !phone ||
    !addressBarangay ||
    !addressCity ||
    !addressProvince ||
    !guardianFirstName ||
    !guardianLastName ||
    !guardianRelationship ||
    !guardianContactNumber ||
    !lastSchoolName ||
    !lastSchoolType ||
    !lastSchoolBarangay ||
    !lastSchoolCity ||
    !lastSchoolProvince ||
    !lastSchoolYear ||
    !lastSchoolYearLevel
  ))) {
    return {
      success: false,
      message: "Complete all required fields before saving the student.",
    };
  }

  if (
    (gender && !enumIncludes(Gender, gender)) ||
    (applicantType && !enumIncludes(ApplicantType, applicantType)) ||
    (branchInput && !branchId) ||
    (programInput && !programId) ||
    (academicLevelInput && !academicLevel) ||
    (profile.birthDate && !birthDate) ||
    (civilStatus &&
      !enumIncludes(CivilStatus, civilStatus)) ||
    (lastSchoolType && !enumIncludes(SchoolType, lastSchoolType)) ||
    (email && !validateEmail(email)) ||
    (phone && !validatePhone(phone)) ||
    (guardianContactNumber && !validatePhone(guardianContactNumber)) ||
    (lastSchoolYear && !validateSchoolYear(lastSchoolYear)) ||
    (lastSchoolGraduationDate && !parsedLastSchoolGraduationDate)
  ) {
    return {
      success: false,
      message: "Complete all required fields with valid information.",
    };
  }

  const selection = branchId && programId ? await validateProgramSelection(branchId, programId, academicLevel) : null;
  if (selection && !selection.success) return selection;
  const { branch, program } = selection ?? {};

  let accountEmailChanged = false;
  let expectedPhotoAccount: UserIdentity | null = null;
  let expectedPhoto: string | null = null;
  let expectedPhotoEmail: string | null | undefined;
  // Check the target before uploading; the transaction repeats this check before any writes.
  const imageEntries = formData.getAll("image");
  const changingImage = formData.has("removeImage") || imageEntries.length > 1 || imageEntries.some(
    (entry) => typeof entry === "string" || entry.size > 0,
  );
  if (changingImage) {
    try {
      const application = await prisma.admissionApplication.findFirst({
        where: { id: applicationId, studentId, ...(approvedOnly ? { applicationStatus: ApplicationStatus.approved } : {}) },
        select: { id: true },
      });
      if (!application) return { success: false, message: "Student admission record not found. Reload the page and try again." };
      const saved = await prisma.student.findUnique({ where: { id: studentId }, select: { email: true, userImage: true } });
      if (!saved) return { success: false, message: "Student admission record not found. Reload the page and try again." };
      expectedPhotoEmail = saved.email;
      expectedPhoto = saved.userImage ?? null;
      expectedPhotoAccount = await getUserForProfile(prisma, { kind: "student", id: studentId });
    } catch { return { success: false, message: "Unable to load the student's record. Please try again." }; }
  }
  const image = await prepareProfileImage(formData, `student:${studentId}`);
  if (!image.success) return image;

  try {
    accountEmailChanged = await runLastSchoolTransaction(async (transaction) => {
      const student = await transaction.student.findUnique({
        where: {
          id: studentId,
        },
        select: {
          firstName: true,
          lastName: true,
          birthDate: true,
          studentStatus: true,
          email: true,
          userImage: true,
          addressId: true,
          guardians: guardianLinkSelect,
        },
      });

      const application = await transaction.admissionApplication.findFirst({
        where: {
          id: applicationId,
          studentId,
          ...(approvedOnly ? { applicationStatus: ApplicationStatus.approved } : {}),
        },
        select: {
          id: true,
          applicantType: true,
          branchId: true,
          programId: true,
          academicLevel: true,
          applicationStatus: true,
          submittedAt: true,
          lastSchoolId: true,
          lastSchool: { select: { schoolName: true, schoolType: true } },
        },
      });

      if (!student || !application) {
        throw new Error("Student admission record not found.");
      }
      if (student.studentStatus !== "Active" && (!approvedOnly || !targetStatus)) {
        throw new StudentAccountEditError("Edit historical records in Manage Students and select a status.");
      }
      if (approvedOnly && targetStatus && student.studentStatus !== readFormText(formData, "previousStatus")) {
        throw new StudentAccountEditError("Student status changed. Reload the page and try again.");
      }
      if (approveAdmission && application.applicationStatus === ApplicationStatus.draft) {
        throw new StudentAccountEditError("Draft applications cannot be approved. The admission application must be submitted first.");
      }

      // Admissions can save an incomplete record; non-null identity and admission
      // choices keep their stored values when an administrator leaves them blank.
      const savedProfile = {
        ...profile,
        firstName: firstName || student.firstName,
        lastName: lastName || student.lastName,
        email: historical ? email : email || normalizeEmail(student.email ?? ""),
      };
      const savedBirthDate = historical ? birthDate : birthDate ?? student.birthDate;
      if (!historical && (!savedProfile.email || !savedBirthDate)) {
        throw new StudentAccountEditError("An active student needs an email address and birth date.");
      }
      const savedApplicantType = applicantType || application.applicantType;
      const savedAcademicLevel = academicLevel ?? getAcademicLevelOption(application.academicLevel);
      const [savedBranch, savedProgram] = branch && program
        ? [branch, program]
        : await getAdminProgramSelection(branchId ?? application.branchId, programId ?? application.programId);
      if (!savedBranch || !savedProgram || !savedAcademicLevel || !enumIncludes(ApplicantType, savedApplicantType)) {
        throw new StudentAccountEditError("Select a valid branch, program, and academic level.");
      }
      if (!isAcademicLevelAllowedForProgram(savedProgram.programType, savedAcademicLevel.value)) {
        throw new StudentAccountEditError("Select an academic level that matches the program type.");
      }

      const photoAccount = image.change ? await getUserForProfile(transaction, { kind: "student", id: studentId }) : null;
      if (image.change && (student.email !== expectedPhotoEmail || (student.userImage ?? null) !== expectedPhoto ||
        photoAccount?.id !== expectedPhotoAccount?.id || photoAccount?.email !== expectedPhotoAccount?.email ||
        photoAccount?.userImage !== expectedPhotoAccount?.userImage)) {
        throw new StudentAccountEditError("The student's profile or account changed. Reload the page and try again.");
      }
      const account = await syncStudentAccountEmail(transaction, studentId, student.email, savedProfile.email);
      if (account.accountId && targetStatus && targetStatus !== student.studentStatus && !account.emailChanged) {
        await transaction.user.update({
          where: { id: account.accountId }, data: { sessionVersion: { increment: 1 } },
        });
        await transaction.verificationToken.deleteMany({ where: { userId: account.accountId } });
      }
      if (image.change && account.accountId) {
        if (!photoAccount || photoAccount.id !== account.accountId) {
          throw new StudentAccountEditError("The student's account changed. Reload the page and try again.");
        }
        const updated = await transaction.user.updateMany({
          where: { id: account.accountId, role: UserRole.student, email: account.emailChanged ? savedProfile.email : photoAccount.email, userImage: photoAccount.userImage },
          data: { userImage: image.change.value },
        });
        if (updated.count !== 1) throw new StudentAccountEditError("The student's account changed. Reload the page and try again.");
      }

      const addressData = addressDataFromProfile(profile, "address");
      let addressId = student.addressId;

      if (requireComplete || Object.values(addressData).some(Boolean)) {
        addressId = await saveStudentAddress(transaction, student.addressId, addressData);
      }

      const primaryGuardianLink = student.guardians[0];
      const guardianData = guardianDataFromProfile(profile);

      if (requireComplete || guardianRelationship || Object.values(guardianData).some(Boolean)) {
        await saveStudentGuardian(transaction, studentId, primaryGuardianLink, guardianData, guardianRelationship);
      }

      const hasSchoolDetails = studentUpdateFields.some((field) =>
        field.startsWith("lastSchool") &&
        !["lastSchoolYear", "lastSchoolYearLevel", "lastSchoolGraduationDate"].includes(field) &&
        Boolean(profile[field]),
      );
      const lastSchool = requireComplete || hasSchoolDetails
        ? await resolveLastSchool(transaction, {
            ...profile,
            lastSchoolName: lastSchoolName || application.lastSchool?.schoolName || "",
            lastSchoolType: lastSchoolType || application.lastSchool?.schoolType || SchoolType.Other,
          }, selectedSchoolInput || undefined, { allowIncomplete: !requireComplete })
        : null;

      await transaction.admissionApplication.update({
        where: {
          id: applicationId,
        },
        data: {
          applicantType: savedApplicantType as ApplicantTypeValue,
          branchId: savedBranch.id,
          programType: savedProgram.programType,
          programId: savedProgram.id,
          academicLevel: savedAcademicLevel.value,
          ...(approveAdmission ? {
            applicationStatus: ApplicationStatus.approved,
            submittedAt: application.submittedAt ?? new Date(),
          } : {}),
          ...(lastSchool ? { lastSchoolId: lastSchool.id } : {}),
          LSSchoolYearEnd: lastSchoolYear || null,
          LSAttainedLevelText: lastSchoolYearLevel || null,
          LSGraduationDate: parsedLastSchoolGraduationDate,
        },
      });

      await transaction.student.update({
        where: {
          id: studentId,
        },
        data: {
          ...studentDataFromProfile(savedProfile, savedBirthDate),
          studentStatus: targetStatus ?? student.studentStatus,
          email: savedProfile.email || null,
          studentNumber: studentNumber || null,
          addressId,
          ...(image.change ? { userImage: image.change.value } : {}),
        },
      });
      return account.emailChanged;
    });
  } catch (error) {
    await cleanupProfileImage(image.change);
    if (selectedSchoolInput && error instanceof Error && error.name === "LastSchoolSelectionError") return { success: false, message: "The selected school changed. Reload the page and select it again." };
    return studentSaveFailure(error, "update");
  }

  revalidatePath("/portal/admission");
  revalidatePath("/portal/dashboard");
  revalidatePath(`/portal/admission/${applicationId.toString()}/edit`);
  revalidatePath("/portal/students");
  revalidatePath(`/portal/students/${applicationId.toString()}`);
  revalidatePath(`/portal/students/${applicationId.toString()}/edit`);
  revalidatePath("/portal/information");
  revalidatePath("/portal/users");
  revalidatePath("/portal/last-schools");
  revalidatePath("/portal/last-schools/[schoolId]/students", "page");
  if (image.change) revalidatePath("/portal", "layout");

  const savedMessage = approveAdmission ? "Student details updated and admission approved." : "Student details updated.";
  return {
    success: true,
    message: historical ? "Historical student saved. Student portal access is disabled." : accountEmailChanged
      ? `${savedMessage} The student must sign in with the new email and verify it before using the portal.`
      : savedMessage,
  };
}
