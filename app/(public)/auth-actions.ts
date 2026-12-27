"use server";

import { requestPasswordReset, resetPassword } from "@/lib/auth/password-reset";
import { activateTeacher } from "@/lib/teachers/activation";
import { sendEmailVerification, confirmEmailVerification } from "@/lib/auth/email-verification";

export async function requestPasswordResetAction(...args: Parameters<typeof requestPasswordReset>) {
  return requestPasswordReset(...args);
}

export async function resetPasswordAction(...args: Parameters<typeof resetPassword>) {
  return resetPassword(...args);
}

export async function activateTeacherAction(...args: Parameters<typeof activateTeacher>) {
  return activateTeacher(...args);
}

export async function sendVerificationEmailAction(...args: Parameters<typeof sendEmailVerification>) {
  return sendEmailVerification(...args);
}

export async function confirmEmailVerificationAction(...args: Parameters<typeof confirmEmailVerification>) {
  return confirmEmailVerification(...args);
}
