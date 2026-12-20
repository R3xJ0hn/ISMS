"use server";

import { isRedirectError } from "next/dist/client/components/redirect-error";
import { getClassRosterReviewReport } from "@/lib/classes/roster-review";
import { createClass, updateClass, updateClassStatus } from "@/lib/classes/admin";
import { updateCrossMatchEnrollment } from "@/lib/classes/roster-actions";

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
