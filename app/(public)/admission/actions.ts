"use server";

import {
  submitAdmissionApplication as submitAdmissionApplicationFromServer,
  verifyCurrentStudent as verifyCurrentStudentFromServer,
} from "@/lib/admission/applications";
import {
  getAdmissionBranches as getAdmissionBranchesFromServer,
  getAdmissionProgramOptions as getAdmissionProgramOptionsFromServer,
} from "@/lib/admission/catalog";
import type { AdmissionIdentityInput, AdmissionRecoveryInput, VerifyCurrentStudentInput } from "@/lib/types/admission";
import { getAdmissionLastSchools as getAdmissionLastSchoolsFromServer } from "@/lib/admission/last-school-catalog";
import { checkAdmissionIdentity as checkAdmissionIdentityFromServer, recoverAdmissionRecord as recoverAdmissionRecordFromServer } from "@/lib/admission/recovery";

export async function checkAdmissionIdentity(input: AdmissionIdentityInput) {
  return checkAdmissionIdentityFromServer(input);
}

export async function recoverAdmissionRecord(input: AdmissionRecoveryInput) {
  return recoverAdmissionRecordFromServer(input);
}

export async function getAdmissionBranches() {
  return getAdmissionBranchesFromServer();
}

export async function getAdmissionProgramOptions(branchId: string) {
  return getAdmissionProgramOptionsFromServer(branchId);
}

export async function getAdmissionLastSchools() {
  return getAdmissionLastSchoolsFromServer();
}

export async function verifyCurrentStudent(input: VerifyCurrentStudentInput) {
  return verifyCurrentStudentFromServer(input);
}

export async function submitAdmissionApplication(
  form: Record<string, string>,
  consent: boolean
) {
  return submitAdmissionApplicationFromServer(form, consent);
}
