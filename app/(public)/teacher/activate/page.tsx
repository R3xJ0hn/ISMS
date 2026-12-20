import type { Metadata } from "next";
import { AccountCard } from "@/components/auth/account-card";
import { getTeacherActivationRecord } from "@/lib/teachers/activation";
import { AccountPasswordForm } from "@/components/auth/password-setup-form";

export const metadata: Metadata = {
  title: "Activate Teacher Account | MyDCSAePortal",
  description: "Verify your email and choose a password for your teacher account.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function TeacherActivationPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const activationToken = typeof token === "string" && token.length <= 4096 ? token : "";
  const teacher = activationToken ? await getTeacherActivationRecord(activationToken) : null;

  return (
    <AccountCard teacher>
      <AccountPasswordForm mode="teacher" key={activationToken} token={activationToken} record={teacher} />
    </AccountCard>
  );
}
