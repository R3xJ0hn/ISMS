import type { Metadata } from "next";
import { AccountCard } from "@/components/auth/account-card";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password | MyDCSAePortal",
  description: "Request a password reset email for your portal account.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function ForgotPasswordPage() {
  return (
    <AccountCard>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-950">Forgot your password?</h1>
      <p className="mb-6 mt-3 text-sm leading-6 text-gray-600">Enter your account email or the email saved in your Teacher employee record. We will email instructions to set or reset your password. Links expire after 30 minutes.</p>
      <ForgotPasswordForm />
    </AccountCard>
  );
}
