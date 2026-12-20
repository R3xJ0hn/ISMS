import type { Metadata } from "next";
import { AccountCard } from "@/components/auth/account-card";
import { getPasswordResetRecord } from "@/lib/auth/password-reset";
import { AccountPasswordForm } from "@/components/auth/password-setup-form";

export const metadata: Metadata = {
  title: "Reset Password | MyDCSAePortal",
  description: "Choose a new password for your portal account.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const resetToken = typeof token === "string" && token.length <= 4096 ? token : "";
  const record = resetToken ? await getPasswordResetRecord(resetToken) : null;

  return (
    <AccountCard>
      <AccountPasswordForm mode="reset" key={resetToken} token={resetToken} record={record} />
    </AccountCard>
  );
}
