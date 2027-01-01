"use server";

import {
  changeStudentStatus,
  addAdmittedStudentAction as addAdmittedStudentService,
  bulkAdmitStudentsAction as bulkAdmitStudentsService,
  editAdmittedStudentAction as editAdmittedStudentService,
  editManagedStudentAction as editManagedStudentService,
  updateApplicationStatusAction as updateApplicationStatusService,
} from "@/lib/admission/admin";
import { getAdmittedStudentDetails as getAdmittedStudentDetailsService } from "@/lib/admission/managed-students";

export type {
  AddAdmittedStudentState,
  BulkAdmitStudentsState,
  EditAdmittedStudentState,
  UpdateApplicationStatusState,
} from "@/lib/admission/admin";

export async function addAdmittedStudentAction(...args: Parameters<typeof addAdmittedStudentService>) {
  return addAdmittedStudentService(...args);
}

export async function bulkAdmitStudentsAction(...args: Parameters<typeof bulkAdmitStudentsService>) {
  return bulkAdmitStudentsService(...args);
}

export async function editAdmittedStudentAction(...args: Parameters<typeof editAdmittedStudentService>) {
  return editAdmittedStudentService(...args);
}

export async function editManagedStudentAction(...args: Parameters<typeof editManagedStudentService>) {
  return editManagedStudentService(...args);
}

export async function updateApplicationStatusAction(...args: Parameters<typeof updateApplicationStatusService>) {
  return updateApplicationStatusService(...args);
}

export async function getAdmittedStudentDetails(applicationId: string) {
  return getAdmittedStudentDetailsService(applicationId);
}

export async function changeStudentStatusAction(applicationId: string, previous: string, next: string) {
  return changeStudentStatus(applicationId, previous, next);
}