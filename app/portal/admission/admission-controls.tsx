"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateApplicationStatusAction } from "./actions";
import { usePortalToast } from "@/components/portal/toasts";
import { filterSelectClass } from "@/components/portal/student-columns";
import { getApplicationStatusLabel } from "@/lib/admission/status";
import { ApplicationStatus } from "@/lib/generated/prisma/enums";
import { cn } from "@/lib/utils";

const choices = [ApplicationStatus.updated, ApplicationStatus.reviewing, ApplicationStatus.approved, ApplicationStatus.rejected];
const statusStyles: Record<string, string> = {
  updated: "bg-violet-50 text-violet-800",
  reviewing: "bg-amber-50 text-amber-900",
  approved: "bg-emerald-50 text-emerald-800",
  rejected: "bg-rose-50 text-rose-800",
};

export function ApplicationStatusSelect({ applicationId, name, status }: {
  applicationId: string;
  name: string;
  status: ApplicationStatus;
}) {
  const notify = usePortalToast();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useOptimistic<string>(status);

  return (
    <select
      aria-label={`Application status for ${name}`}
      value={selected}
      disabled={pending}
      aria-busy={pending}
      className={cn(filterSelectClass, "w-26 cursor-pointer border-current/15 font-medium disabled:cursor-wait disabled:opacity-60", statusStyles[selected])}
      onChange={(event) => {
        const next = event.currentTarget.value;
        startTransition(async () => {
          setSelected(next);
          const data = new FormData();
          data.set("applicationId", applicationId);
          data.set("applicationStatus", next);
          try {
            const result = await updateApplicationStatusAction({ success: false, message: "", status }, data);
            notify(result.message, result.success ? "success" : "error");
          } catch {
            notify("Could not update the application. Refresh and try again.", "error");
          }
        });
      }}
    >
      {choices.map((value) => (
        <option key={value} value={value} className="bg-background text-foreground">{getApplicationStatusLabel(value)}</option>
      ))}
    </select>
  );
}

export function AdmissionBranchFilter({ branches, selectedBranchId }: {
  branches: Array<{ id: string; title: string }>;
  selectedBranchId: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [branchId, setBranchId] = useOptimistic(selectedBranchId);
  return (
    <select
      aria-label="Branch"
      value={branchId}
      disabled={pending}
      className={cn(filterSelectClass, "w-[calc(50%-0.375rem)] @2xl:flex-1 @[54rem]:w-44 @[54rem]:flex-none")}
      onChange={(event) => {
        const id = event.currentTarget.value;
        startTransition(() => {
          setBranchId(id);
          router.replace(id ? `/portal/admission?branchId=${encodeURIComponent(id)}` : "/portal/admission", { scroll: false });
        });
      }}
    >
      <option value="">All branches</option>
      {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.title}</option>)}
    </select>
  );
}
