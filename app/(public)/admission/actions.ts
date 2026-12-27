"use server";

import {
  submitAdmissionApplication as submitAdmissionApplicationService,
  verifyCurrentStudent as verifyCurrentStudentService,
} from "@/lib/admission/applications";
import {
  getAdmissionBranches as getAdmissionBranchesService,
  getAdmissionProgramOptions as getAdmissionProgramOptionsService,
  getAdmissionLastSchools as getAdmissionLastSchoolsService,
} from "@/lib/admission/catalog";
import {
  checkAdmissionIdentity as checkAdmissionIdentityService,
  recoverAdmissionRecord as recoverAdmissionRecordService,
} from "@/lib/admission/recovery";

export async function submitAdmissionApplication(form: Record<string, string>, consent: boolean) {
  return submitAdmissionApplicationService(form, consent);
}

export async function verifyCurrentStudent(...args: Parameters<typeof verifyCurrentStudentService>) {
  return verifyCurrentStudentService(...args);
}

export async function getAdmissionBranches() {
  return getAdmissionBranchesService();
}

export async function getAdmissionProgramOptions(branchId: string) {
  return getAdmissionProgramOptionsService(branchId);
}

export async function getAdmissionLastSchools() {
  return getAdmissionLastSchoolsService();
}

export async function checkAdmissionIdentity(...args: Parameters<typeof checkAdmissionIdentityService>) {
  return checkAdmissionIdentityService(...args);
}

export async function recoverAdmissionRecord(...args: Parameters<typeof recoverAdmissionRecordService>) {
  return recoverAdmissionRecordService(...args);
}
