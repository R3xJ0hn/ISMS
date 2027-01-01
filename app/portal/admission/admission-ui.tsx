"use client";

import { useEffect, useId, useState, type ComponentProps, type ReactNode } from "react";
import { Camera, Undo2, X } from "lucide-react";
import { Dialog } from "radix-ui";

import { ProfileImageField } from "@/components/portal/profile-image-field";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn, getInitials } from "@/lib/utils";

export type { AdmissionOptions } from "@/lib/portal/admission-options";

export function AdmissionField({
  label,
  name,
  error,
  required,
  className,
  children,
}: {
  label: string;
  name?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <label className="block space-y-1.5">
        <span className={cn("block text-sm font-medium", error ? "text-red-700" : "text-foreground")}>
          {label}
          {required && <span aria-hidden="true" className="text-red-600"> *</span>}
        </span>
        {children}
      </label>
      {error && <p id={`student-${name}-error`} className="text-xs font-medium leading-5 text-red-700">{error}</p>}
    </div>
  );
}

export function AdmissionSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-9 w-full min-w-0 truncate rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none transition focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20",
        className
      )}
      {...props}
    />
  );
}

export function AdmissionModal({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  wide,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  wide?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[90vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border border-border bg-background shadow-xl outline-none",
            wide ? "max-w-5xl" : "max-w-3xl",
            className
          )}
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <Dialog.Title className="text-base font-semibold text-foreground">
                {title}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {description}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Close">
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export type StudentPhotoChange = File | "remove" | null;

export function StudentPhotoEditor({ imageUrl, name, studentNumber, value, onChange, disabled, error }: {
  imageUrl?: string | null;
  name: string;
  studentNumber: string;
  value: StudentPhotoChange;
  onChange: (change: StudentPhotoChange) => void;
  disabled: boolean;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<StudentPhotoChange>(null);
  const [valid, setValid] = useState(true);
  const [preview, setPreview] = useState<string>();
  const errorId = useId();
  const src = preview ?? (value === "remove" ? undefined : imageUrl ?? undefined);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function changeOpen(next: boolean) {
    setDraft(null);
    setValid(true);
    setOpen(next);
  }

  function apply(change: StudentPhotoChange) {
    setPreview(change && change !== "remove" ? URL.createObjectURL(change) : undefined);
    onChange(change);
    changeOpen(false);
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-4 rounded-2xl border bg-card bg-linear-to-r from-violet-500/6 to-transparent p-4 shadow-xs @xl:p-5">
      <Avatar className="size-14 ring-4 ring-white @xl:size-16">
        <AvatarImage src={src} alt={`Profile photo for ${name}`} className="object-cover" />
        <AvatarFallback className="bg-violet-100 text-xl font-semibold text-violet-800">{getInitials(name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 wrap-anywhere">
        <h2 className="text-lg leading-tight font-semibold tracking-tight @xl:text-xl">{name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Student No. {studentNumber || "Pending"}</p>
        {value && <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
          <span role="status" className="text-amber-800">{value === "remove" ? "Photo will be removed on save" : "New photo ready to save"}</span>
          <button type="button" onClick={() => apply(null)} className="inline-flex items-center gap-1 font-medium text-violet-700 hover:underline">
            <Undo2 className="size-3.5" aria-hidden="true" />Undo
          </button>
        </div>}
      </div>
      <AdmissionModal open={open} onOpenChange={changeOpen} title="Student photo"
        description="Apply your selection, then save the student record."
        className="max-w-md rounded-2xl"
        trigger={
          <Button type="button" variant="outline" disabled={disabled} aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined} className="rounded-lg @max-sm:size-10 @max-sm:p-0"
            title={src ? "Change photo" : "Add photo"}>
            <Camera aria-hidden="true" className="text-violet-700" />
            <span className="@max-sm:sr-only">{src ? "Change photo" : "Add photo"}</span>
          </Button>
        }>
        <div className="min-h-0 overflow-y-auto [&_fieldset]:border-0 [&_fieldset]:shadow-none [&_legend]:sr-only">
          <ProfileImageField imageUrl={src} displayName={name} onValidityChange={setValid}
            onChange={(changed, file) => setDraft(changed ? file ?? "remove" : null)} />
        </div>
        <div className="flex justify-end gap-2 border-t p-4">
          <Button type="button" variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
          <Button type="button" className="bg-violet-700 text-white hover:bg-violet-800" disabled={!draft || !valid || disabled}
            onClick={() => apply(draft === "remove" && !imageUrl ? null : draft)}>
            {draft === "remove" ? "Remove photo" : "Apply photo"}
          </Button>
        </div>
      </AdmissionModal>
      {error && <p id={errorId} role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </div>
  );
}
