"use server";

import { assignProgramScheme, saveAcademicScheme } from "@/lib/academics/admin";
import { updateBranchPrograms } from "@/lib/branch-programs/admin";
import { updateProgramSubjects } from "@/lib/program-subjects/admin";
import { updateProgram } from "@/lib/programs/admin";
import { createSubject, updateSubject } from "@/lib/subjects/admin";

export async function assignProgramSchemeAction(...args: Parameters<typeof assignProgramScheme>) {
  return assignProgramScheme(...args);
}

export async function saveAcademicSchemeAction(...args: Parameters<typeof saveAcademicScheme>) {
  return saveAcademicScheme(...args);
}

export async function saveBranchProgramsAction(...args: Parameters<typeof updateBranchPrograms>) {
  return updateBranchPrograms(...args);
}

export async function saveProgramSubjectsAction(...args: Parameters<typeof updateProgramSubjects>) {
  return updateProgramSubjects(...args);
}

export async function updateProgramAction(...args: Parameters<typeof updateProgram>) {
  return updateProgram(...args);
}

export async function createSubjectAction(...args: Parameters<typeof createSubject>) {
  return createSubject(...args);
}

export async function updateSubjectAction(...args: Parameters<typeof updateSubject>) {
  return updateSubject(...args);
}
