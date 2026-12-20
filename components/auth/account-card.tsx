import { KeyRound, MailCheck } from "lucide-react";
import type { ReactNode } from "react";

export function AccountCard({ teacher = false, children }: { teacher?: boolean; children: ReactNode }) {
  const Icon = teacher ? MailCheck : KeyRound;
  return (
    <section className="bg-gray-50 px-4 py-12 sm:px-6 sm:py-16">
      <div className="mx-auto w-full max-w-xl rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Icon className="size-6" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-primary">{teacher ? "Teacher account setup" : "Account recovery"}</p>
        {children}
      </div>
    </section>
  );
}
