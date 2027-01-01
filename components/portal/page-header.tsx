import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PortalPageHeading } from "./portal-header";

export const PortalPageHeader = PortalPageHeading;
type PortalPageHeaderProps = ComponentProps<typeof PortalPageHeader>;

/** Common shell for create, edit and assignment pages. Feature pages retain their own data loading. */
export function PortalFormPage({ label, title, description, backHref, backLabel, headerActions, inlineActions, className, children }:
  PortalPageHeaderProps & { backHref: string; backLabel: string; headerActions?: ReactNode; className?: string }
) {
  return (
    <main className={cn("flex flex-1 flex-col gap-6 p-4 md:p-6", className)}>
      <PortalPageHeader label={label} title={title} description={description} backHref={backHref} backLabel={backLabel} inlineActions={inlineActions}>{headerActions}</PortalPageHeader>
      {children}
    </main>
  );
}

export function PortalCount({ count, label }: { count: number; label: string }) {
  return (
    <div className="w-fit rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
      <span className="font-semibold text-foreground">{count}</span>{" "}{label}
    </div>
  );
}

export function PortalEmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="px-6 py-14 text-center">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
