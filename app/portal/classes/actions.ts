"use server";

import { isRedirectError } from "next/dist/client/components/redirect-error";
import { getClassRosterReviewReport } from "@/lib/classes/roster-review";
import { createClass, updateClass, updateClassStatus } from "@/lib/classes/admin";
import { updateCrossMatchEnrollment } from "@/lib/classes/roster-actions";
import { publishClassGrades } from "@/lib/classes/grade-archive";
import { requireAdmin } from "@/lib/auth";
import { getAdmissionLastSchools } from "@/lib/admission/catalog";
import { getPortalAdmissionOptions } from "@/lib/portal/admission-options";

export async function archiveGradesAction(form: FormData) {
  return publishClassGrades(form);
}

export async function getCrossMatchAdmissionOptions() {
  await requireAdmin();
  const [options, lastSchools] = await Promise.all([getPortalAdmissionOptions(), getAdmissionLastSchools()]);
  return { options, lastSchools: lastSchools.schools, lastSchoolsError: lastSchools.error };
}

/** The report service authorizes access before reading records or refreshing its cache. */
export async function getClassRosterReviewAction(refresh = false) {
  try {
    const report = await getClassRosterReviewReport({ refresh: refresh === true });
    return { success: true as const, report };
  } catch (error) {
    return { success: false as const, reason: isRedirectError(error) ? "unauthorized" as const : "unavailable" as const };
  }
}

export async function createClassAction(...args: Parameters<typeof createClass>) {
  return createClass(...args);
}

export async function updateClassAction(...args: Parameters<typeof updateClass>) {
  return updateClass(...args);
}

export async function updateClassStatusAction(form: FormData) {
  return updateClassStatus(form);
}

export async function updateCrossMatchEnrollmentAction(form: FormData) {
  return updateCrossMatchEnrollment(form);
}
