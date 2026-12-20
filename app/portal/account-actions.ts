"use server";

import { createEmployee, updateEmployee } from "@/lib/employees/admin";
import { inviteTeacher } from "@/lib/teachers/admin";
import { updateUserImage } from "@/lib/users/admin";

export async function createEmployeeAction(...args: Parameters<typeof createEmployee>) {
  return createEmployee(...args);
}

export async function updateEmployeeAction(...args: Parameters<typeof updateEmployee>) {
  return updateEmployee(...args);
}

export async function sendTeacherSetupEmailAction(...args: Parameters<typeof inviteTeacher>) {
  return inviteTeacher(...args);
}

export async function updateUserImageAction(...args: Parameters<typeof updateUserImage>) {
  return updateUserImage(...args);
}
