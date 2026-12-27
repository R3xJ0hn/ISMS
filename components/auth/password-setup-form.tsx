"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PasswordResetFormState } from "@/lib/auth/password-reset-validation";
import { setStudentPortalPassword, type SetStudentPasswordFormState } from "@/app/(public)/admission/update/actions";
import type { StudentUpdatePasswordRecord } from "@/lib/admission/student-password-reset";
import { activateTeacherAction, resetPasswordAction } from "@/app/(public)/auth-actions";

const initialState: PasswordResetFormState = { success: false, message: "" };

type PasswordMode = "reset" | "teacher" | "student";

function PasswordFields({ mode, errors, pending }: {
  mode: PasswordMode;
  errors?: PasswordResetFormState["fieldErrors"];
  pending: boolean;
}) {
  const prefix = mode === "teacher" ? "teacher-activation-" : mode === "reset" ? "reset-password-" : "";
  const fields = [
    { name: "password", label: mode === "teacher" ? "Password" : "New password" },
    { name: "confirmPassword", label: mode === "reset" ? "Confirm new password" : "Confirm password" },
  ] as const;

  return (
    <fieldset disabled={pending} className="space-y-5">
      <legend className="sr-only">Choose your password</legend>
      {fields.map(({ name, label }) => {
        const id = prefix + name;
        const error = errors?.[name];
        const help = name === "password" && mode !== "student";
        const description = [help && id + "-help", error && id + "-error"].filter(Boolean).join(" ");
        return (
          <div key={name} className="space-y-2">
            <label htmlFor={id} className="block text-sm font-medium text-gray-950">
              {label} {mode !== "student" && <span className="text-destructive">*</span>}
            </label>
            <Input id={id} name={name} type="password" required autoComplete="new-password"
              autoCapitalize="none" spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={description || undefined}
              className={mode === "student" ? "h-11 bg-white" : undefined}
              minLength={name === "password" || mode === "student" ? 8 : undefined}
            />
            {help && <p id={id + "-help"} className="text-xs leading-5 text-gray-500">Use at least 8 characters with uppercase and lowercase letters, a number, and a symbol.</p>}
            {error && <p id={id + "-error"} className="text-sm text-destructive">{error}</p>}
          </div>
        );
      })}
    </fieldset>
  );
}

type AccountPasswordProps = { token: string } & (
  | { mode: "reset"; record: { email: string; accountSetup?: boolean } | null }
  | { mode: "teacher"; record: { fullName: string; emailAddress: string } | null }
);

export function AccountPasswordForm({ mode, record, token }: AccountPasswordProps) {
  const teacher = mode === "teacher";
  const action = teacher ? activateTeacherAction : resetPasswordAction;
  const [state, formAction, pending] = useActionState(action, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const [accountSetup] = useState(!teacher && record?.accountSetup === true);
  const errors = state.fieldErrors;

  useEffect(() => {
    if (state.message) formRef.current?.reset();
  }, [state]);

  if (state.success) {
    return (
      <div className="space-y-5">
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950">{teacher ? "Your teacher account is ready" : accountSetup ? "Teacher account ready" : "Password updated"}</h1>
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm leading-6 text-green-700">{state.message}</p>
        <Button asChild className="h-11 w-full"><Link href="/login" prefetch={false}>{teacher ? "Sign in to your teacher account" : "Sign in with your new password"}</Link></Button>
      </div>
    );
  }
  if (!record) {
    return (
      <div className="space-y-5">
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950">
          {teacher ? "This account setup email is unavailable" : "This password reset link is unavailable"}
        </h1>
        <p className="text-sm leading-6 text-gray-600">
          {teacher ? "The account setup has expired, was already completed, or is no longer valid. Please ask your administrator to resend it."
            : "The link has expired, was already used, or is no longer valid. Request a new password reset email to continue."}
        </p>
        {!teacher && <Button asChild className="h-11 w-full"><Link href="/forgot-password">Request a new reset email</Link></Button>}
        <Link href="/login" className="block text-center text-sm font-medium text-primary underline underline-offset-4">Back to sign in</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950">{teacher ? "Welcome, " + record.fullName : accountSetup ? "Create your password" : "Choose a new password"}</h1>
      <p className="mt-3 text-sm leading-6 text-gray-600">{teacher ? "Choose your password to verify your email and create your teacher account."
        : accountSetup ? "Choose a password to activate your teacher account." : "Reset the password for your portal account."}</p>
      <p className="mb-6 mt-2 break-all font-semibold text-gray-950">{teacher ? record.emailAddress : record.email}</p>
      <form ref={formRef} action={formAction} aria-busy={pending} className="space-y-5">
        <input type="hidden" name="token" value={token} />
        {state.message && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">{state.message}</p>}
        {errors?.token && <p role="alert" className="text-sm text-destructive">{errors.token}</p>}
        <PasswordFields mode={mode} pending={pending} errors={errors} />
        <Button type="submit" disabled={pending} className="h-11 w-full">
          <ShieldCheck aria-hidden="true" />
          {teacher ? (pending ? "Activating..." : "Verify email and activate account")
            : pending ? "Saving..." : accountSetup ? "Create password" : "Reset password"}
        </Button>
      </form>
    </div>
  );
}

export function SetStudentPasswordForm({ student, portalLabel }: { student: StudentUpdatePasswordRecord; portalLabel: string }) {
  const [state, formAction, pending] = useActionState<SetStudentPasswordFormState, FormData>(setStudentPortalPassword, { status: "idle", message: "" });
  return (
    <form action={formAction} aria-busy={pending} className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <input type="hidden" name="token" value={student.token} />
      <div className="border-b border-gray-200 px-5 py-5 sm:px-7">
        <p className="text-xs font-bold uppercase tracking-widest text-secondary">Portal access</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950">Create your portal password</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">Use this password with {student.email} when signing in to {portalLabel}.</p>
      </div>
      <div className="space-y-5 px-5 py-6 sm:px-7">
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
          {student.displayName && <p className="text-sm font-semibold text-gray-950">{student.displayName}</p>}
          <p className="mt-1 text-sm text-gray-600">{student.email}</p>
        </div>
        <PasswordFields mode="student" pending={pending} />
      </div>
      <div className="flex flex-col gap-4 border-t border-gray-200 bg-gray-50 px-5 py-5 sm:px-7">
        {state.message && <p role="alert" aria-atomic="true" className="text-sm font-medium text-red-700">{state.message}</p>}
        <Button type="submit" disabled={pending} className="h-11 self-end px-5">{pending ? "Saving..." : "Set password"}</Button>
      </div>
    </form>
  );
}
