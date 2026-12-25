import type { Prisma } from "@/lib/generated/prisma/client";
import {
  ApplicationStatus,
  UserRole,
  VerificationTokenPurpose,
} from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { recordPublicAuthAttempt } from "@/lib/auth/password-reset-rate-limit";
import { validateAuthUrl } from "@/lib/auth/tokens";
import { formatAcademicLevel } from "@/lib/academic-levels";
import {
  escapeHtml,
  formatDateTime,
  formatStudentName,
  literalInsensitiveEquality,
  normalizeEmail,
  sanitizeInputText,
  sanitizeText,
} from "@/lib/utils";
import { validateEmail } from "@/lib/validation";
import type {
  AdmissionDuplicateCheckResult,
  AdmissionIdentityInput,
  AdmissionRecoveryInput,
  AdmissionRecoveryResult,
} from "@/lib/types/admission";
import { admissionIdentityWhere, normalizeAdmissionIdentity } from "./identity";
import {
  createStudentUpdateUrl,
  verifyStudentUpdateToken,
} from "./student-update";
import { getApplicationStatusLabel } from "./status";

const retryMessage =
  "We could not check your admission record right now. Please try again.";
const mismatchMessage =
  "We could not match that email to the details you entered. Use the email already saved with the school, or contact the registrar.";
const unavailableMessage =
  "Your record needs to be checked by the registrar. Please contact the school for help.";
const throttledMessage =
  "Too many requests. Please wait a few minutes before trying again.";
const setupRequiredHash = "!password-setup-required";
const studentSelect = {
  id: true,
  studentNumber: true,
  email: true,
  firstName: true,
  middleName: true,
  lastName: true,
  suffix: true,
  applications: {
    orderBy: [
      { submittedAt: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    select: {
      id: true,
      applicationStatus: true,
      remarks: true,
      submittedAt: true,
      createdAt: true,
      academicLevel: true,
      branch: { select: { title: true } },
      program: { select: { code: true, label: true } },
    },
  },
} as const satisfies Prisma.StudentSelect;
type RecoveryStudent = Prisma.StudentGetPayload<{
  select: typeof studentSelect;
}>;
type RecoveryApplication = RecoveryStudent["applications"][number];

export async function checkAdmissionIdentity(
  input: AdmissionIdentityInput,
): Promise<AdmissionDuplicateCheckResult> {
  const identity = normalizeAdmissionIdentity(input);
  const where = admissionIdentityWhere(input);
  if (!identity || !where)
    return {
      success: false,
      message: "Enter a valid first name, last name, and birth date.",
    };
  try {
    const identifier = JSON.stringify([
      identity.firstName.toLowerCase(),
      identity.lastName.toLowerCase(),
      identity.birthDate,
    ]);
    if (
      !(await recordPublicAuthAttempt({
        scope: "admissionLookup",
        identifier,
        ipLimit: 40,
        identifierLimit: 10,
      }))
    )
      return { success: false, message: throttledMessage };
    const record = await prisma.student.findFirst({
      where,
      select: { id: true },
    });
    return { success: true, exists: Boolean(record) };
  } catch {
    return { success: false, message: retryMessage };
  }
}

function reviewSlipEmail(
  student: RecoveryStudent,
  application: RecoveryApplication,
) {
  const name = sanitizeText(formatStudentName(student));
  const originalReference = application.remarks?.match(
    /\bAdmission\s+submission\s+(\d{8})\b/i,
  )?.[1];
  const referenceLabel = originalReference
    ? "Submission reference"
    : "Application ID";
  const reference = originalReference ?? application.id.toString();
  const date = formatDateTime(application.submittedAt ?? application.createdAt);
  const fields = [
    [referenceLabel, reference],
    ["Student", name],
    ["Recorded at", `${date} (Philippine time)`],
    ["Branch", application.branch.title],
    ["Program", `${application.program.code} — ${application.program.label}`],
    ["Year level", formatAcademicLevel(application.academicLevel)],
    ["Status", getApplicationStatusLabel(application.applicationStatus)],
  ];
  const requirements =
    "Bring a valid ID, report card or transcript, birth certificate, and latest 2x2 photo to the registrar office for manual review.";
  return {
    subject: "Your Admission Manual Review Slip",
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#111827;max-width:640px;margin:auto">
      <h1 style="font-size:24px">Admission Manual Review Slip</h1><p>Hello ${escapeHtml(name)},</p>
      <p>Your admission record is already saved. Keep this email or print it for your registrar visit.</p>
      <table style="width:100%;border-collapse:collapse">${fields.map(([label, value]) => `<tr><th style="padding:10px;text-align:left;border-bottom:1px solid #e5e7eb">${escapeHtml(label)}</th><td style="padding:10px;border-bottom:1px solid #e5e7eb">${escapeHtml(value)}</td></tr>`).join("")}</table>
      <h2 style="font-size:18px">Registrar office requirements</h2><p>${requirements}</p>
      <p>This slip confirms a saved application. Admission approval is handled by the registrar.</p></div>`,
    text: [
      "Admission Manual Review Slip",
      "",
      `Hello ${name},`,
      "Your admission record is already saved.",
      "",
      ...fields.map(([label, value]) => `${label}: ${sanitizeText(value)}`),
      "",
      requirements,
      "",
      "This slip confirms a saved application. Admission approval is handled by the registrar.",
    ].join("\n"),
  };
}

function passwordSetupEmail(student: RecoveryStudent, setupUrl: string) {
  const name = sanitizeText(formatStudentName(student));
  const url = validateAuthUrl(
    setupUrl,
    "Invalid student password setup URL.",
  ).toString();
  return {
    subject: "Create your ISMS student password",
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#111827"><p>Hello ${escapeHtml(name)},</p>
      <p>Your student record is already saved with the school. Use the link below to verify your email and choose your portal password.</p>
      <p><a href="${escapeHtml(url)}" style="display:inline-block;background:#0f766e;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Create your password</a></p>
      <p>This link expires in 1 hour and can be used once. Your email is verified after you choose your password.</p>
      <p>If you did not request this email, you can ignore it.</p></div>`,
    text: [
      `Hello ${name},`,
      "",
      "Your student record is already saved with the school.",
      "Verify your email and choose your portal password:",
      url,
      "",
      "This link expires in 1 hour and can be used once. Your email is verified after you choose your password.",
      "If you did not request this email, you can ignore it.",
    ].join("\n"),
  };
}

async function discardSetupLink(url: URL) {
  try {
    const claims = verifyStudentUpdateToken(
      url.searchParams.get("token") ?? "",
    );
    if (claims?.userId)
      await prisma.verificationToken.deleteMany({
        where: {
          jti: claims.jti,
          userId: BigInt(claims.userId),
          purpose: VerificationTokenPurpose.studentUpdate,
          consumedAt: null,
        },
      });
  } catch {
    /* Cleanup must not disclose token or account information. */
  }
}

const forgotPasswordResult: AdmissionRecoveryResult = {
  success: true,
  kind: "forgot-password",
  message:
    "A student portal account is already available. Continue to Forgot password to set or reset its password.",
};

export async function recoverAdmissionRecord(
  input: AdmissionRecoveryInput,
): Promise<AdmissionRecoveryResult> {
  const where = admissionIdentityWhere(input);
  const email = normalizeEmail(sanitizeInputText(input?.email));
  if (!where || !validateEmail(email) || email.length > 320)
    return {
      success: false,
      message: "Enter your personal details and a valid saved email address.",
    };
  try {
    if (
      !(await recordPublicAuthAttempt({
        scope: "admissionRecovery",
        identifier: email,
      }))
    )
      return { success: false, message: throttledMessage };
    const students = await prisma.student.findMany({
      where: { ...where, studentStatus: "Active", email: literalInsensitiveEquality(email) },
      select: studentSelect,
      take: 2,
    });
    if (students.length !== 1)
      return { success: false, message: mismatchMessage };
    const student = students[0];
    if (!student.email || normalizeEmail(student.email) !== email)
      return { success: false, message: mismatchMessage };
    const accounts = await prisma.user.findMany({
      where: { email: literalInsensitiveEquality(email) },
      select: { id: true, email: true, role: true, passwordHash: true },
      take: 2,
    });
    if (
      accounts.length > 1 ||
      accounts.some(
        (account) =>
          account.role !== UserRole.student ||
          normalizeEmail(account.email) !== email,
      )
    )
      return { success: false, message: unavailableMessage };
    const admitted =
      Boolean(student.studentNumber?.trim()) ||
      student.applications.some(
        (application) =>
          application.applicationStatus === ApplicationStatus.approved,
      );
    if (!admitted) {
      const application = student.applications[0];
      if (!application) return { success: false, message: unavailableMessage };
      await sendEmail(
        { to: email, ...reviewSlipEmail(student, application) },
        "Unable to send the admission review slip.",
      );
      return {
        success: true,
        kind: "review-slip",
        message:
          "Your admission review slip has been sent to your saved email. Check your inbox or spam folder.",
      };
    }
    if (accounts.length === 1) return forgotPasswordResult;
    const setupUrl = new URL(
      await createStudentUpdateUrl(student.id.toString(), email),
    );
    setupUrl.pathname = "/admission/update/password";
    try {
      // An account could have been activated after the first lookup. Never send a
      // first-password link for an account whose password is already configured.
      const current = await prisma.user.findMany({
        where: { email: literalInsensitiveEquality(email) },
        select: { id: true, role: true, email: true, passwordHash: true },
        take: 2,
      });
      if (
        current.length !== 1 ||
        current[0].role !== UserRole.student ||
        normalizeEmail(current[0].email) !== email
      ) {
        await discardSetupLink(setupUrl);
        return { success: false, message: unavailableMessage };
      }
      if (current[0].passwordHash !== setupRequiredHash) {
        await discardSetupLink(setupUrl);
        return forgotPasswordResult;
      }
      const claims = verifyStudentUpdateToken(
        setupUrl.searchParams.get("token") ?? "",
      );
      if (
        !claims ||
        claims.userId !== current[0].id.toString() ||
        claims.email !== email
      ) {
        await discardSetupLink(setupUrl);
        return { success: false, message: retryMessage };
      }
      await sendEmail(
        { to: email, ...passwordSetupEmail(student, setupUrl.toString()) },
        "Unable to send the student password setup email.",
      );
      return {
        success: true,
        kind: "password-setup",
        message:
          "We sent a password setup link to your saved email. Open it to verify your email and choose your portal password.",
      };
    } catch {
      await discardSetupLink(setupUrl);
      return {
        success: false,
        message:
          "We could not send your email right now. Please try again or contact the registrar.",
      };
    }
  } catch {
    return {
      success: false,
      message:
        "We could not send your email right now. Please try again or contact the registrar.",
    };
  }
}
