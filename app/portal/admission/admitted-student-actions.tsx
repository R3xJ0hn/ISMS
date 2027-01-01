"use client";

import Link from "next/link";
import { Eye, Pencil } from "lucide-react";
import { useState } from "react";

import { AdmissionReviewDetails } from "@/app/(public)/admission/components/review-step";
import { AdmissionModal } from "@/app/portal/admission/admission-ui";
import { getAdmittedStudentDetails } from "@/app/portal/admission/actions";
import type { AdmittedStudentPayload } from "@/lib/admission/records";
import { Button } from "@/components/ui/button";
import { usePortalToast } from "@/components/portal/toasts";

export function AdmittedStudentActions({ applicationId, name }: { applicationId: string; name: string }) {
  const [viewOpen, setViewOpen] = useState(false);
  const [details, setDetails] = useState<AdmittedStudentPayload | null>(null);
  const notify = usePortalToast();
  const [loadingDetails, setLoadingDetails] = useState(false);

  async function loadDetails() {
    if (details || loadingDetails) return;
    setLoadingDetails(true);
    try {
      setDetails(await getAdmittedStudentDetails(applicationId));
    } catch (error) {
      console.error("Failed to load admitted student details:", error);
      notify("Student details could not be loaded.", "error");
    } finally {
      setLoadingDetails(false);
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <AdmissionModal
        open={viewOpen}
        onOpenChange={(open) => {
          setViewOpen(open);
          if (open) void loadDetails();
        }}
        trigger={<Button type="button" variant="ghost" size="icon-sm" title="View application" aria-label={`View application for ${name}`} className="text-slate-600 hover:bg-violet-50 hover:text-violet-800"><Eye /></Button>}
        title="Application details"
        description={name}
        wide
      >
        <div className="overflow-y-auto p-5">
          {details ? (
            <AdmissionReviewDetails form={details.reviewForm} showConsent={false} className="max-h-none" />
          ) : (
            <p className="text-sm text-muted-foreground">
              {loadingDetails ? "Loading student details..." : "Student details are unavailable."}
            </p>
          )}
        </div>
      </AdmissionModal>
      <Button asChild variant="ghost" size="icon-sm" title="Edit application" aria-label={`Edit application for ${name}`} className="text-slate-600 hover:bg-violet-50 hover:text-violet-800">
        <Link href={`/portal/admission/${applicationId}/edit`}><Pencil /></Link>
      </Button>
    </div>
  );
}
