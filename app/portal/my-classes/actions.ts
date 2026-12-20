"use server";

import {
  removeClassSpreadsheet,
  updateClassSpreadsheet,
  updateClassPeriodVisibility,
} from "@/lib/classes/teacher";

export async function removeClassSpreadsheetAction(...args: Parameters<typeof removeClassSpreadsheet>) {
  return removeClassSpreadsheet(...args);
}

export async function saveClassSpreadsheetAction(...args: Parameters<typeof updateClassSpreadsheet>) {
  return updateClassSpreadsheet(...args);
}

export async function saveClassPeriodVisibilityAction(...args: Parameters<typeof updateClassPeriodVisibility>) {
  return updateClassPeriodVisibility(...args);
}
