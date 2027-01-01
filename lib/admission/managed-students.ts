import "server-only";

import { getCurrentSession, isAdminRole, requireAdmin } from "@/lib/auth";
import { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { parseRecordId } from "@/lib/utils";
import { getPortalAdmissionOptions } from "@/lib/portal/admission-options";
import { getAdmissionLastSchools } from "./catalog";
import { getApplicationStatusLabel } from "./status";
import { admittedStudentInclude, serializeAdmittedStudent } from "./records";
import { prisma } from "@/lib/prisma";
import { getUserForProfile, ProfileIdentityError } from "@/lib/users/profiles";

/** Preserve photos from Manage Users until a student-specific photo is saved. */
export async function getStudentProfileImage(student: { id: bigint; userImage?: string | null }) {
  if (student.userImage) return student.userImage;
  try {
    return (await getUserForProfile(prisma, { kind: "student", id: student.id }))?.userImage ?? null;
  } catch (error) {
    if (error instanceof ProfileIdentityError) return null;
    throw error;
  }
}

export async function getManagedStudentApplication(applicationId: string, { approvedOnly = true }: { approvedOnly?: boolean } = {}) {
  await requireAdmin();
  const id = parseRecordId(applicationId);
  if (!id) return null;

  return prisma.admissionApplication.findFirst({
    where: { id, ...(approvedOnly ? { applicationStatus: ApplicationStatus.approved } : {}) },
    include: admittedStudentInclude,
  });
}

export async function getAdmittedStudentDetails(applicationId: string) {
  const session = await getCurrentSession();
  if (!session?.emailVerified || !isAdminRole(session.role)) return null;
  const id = parseRecordId(applicationId);
  if (!id) return null;
  const record = await prisma.admissionApplication.findUnique({ where: { id }, include: admittedStudentInclude });
  return record ? serializeAdmittedStudent(record) : null;
}

/** Both editors use the same data. Only Admissions may open unapproved applications. */
export async function getStudentEditor(applicationId: string, source: "students" | "admission") {
  const application = await getManagedStudentApplication(applicationId, { approvedOnly: source === "students" });
  if (!application || (source === "admission" && application.student.studentStatus !== "Active")) return null;

  const [options, lastSchools, userImage] = await Promise.all([
    getPortalAdmissionOptions(true),
    getAdmissionLastSchools(),
    getStudentProfileImage(application.student),
  ]);
  return {
    student: { ...serializeAdmittedStudent(application), userImage },
    admissionStatus: getApplicationStatusLabel(application.applicationStatus),
    options,
    currentSchoolVerified: application.lastSchool?.verificationStatus === "verified",
    lastSchools: lastSchools.schools,
    lastSchoolsError: lastSchools.error,
    allowApproval: source === "admission" && ["updated", "submitted", "reviewing", "rejected"].includes(application.applicationStatus),
  };
}
