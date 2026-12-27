"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { studentThumbnailColor } from "@/lib/portal/classroom-colors";
import { cn, getInitials } from "@/lib/utils";
import type { ReactNode } from "react";

export function StudentIdentity({ id, name, imageUrl, nameClassName, secondary }: {
  id: string;
  name: string;
  imageUrl?: string | null;
  nameClassName?: string;
  secondary?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar aria-hidden="true" className="size-9">
        <AvatarImage src={imageUrl?.trim() || undefined} alt="" className="object-cover" />
        <AvatarFallback className={cn("text-xs font-semibold", studentThumbnailColor(id))}>{getInitials(name)}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">
        <span className={cn("font-medium", nameClassName)}>{name}</span>
        {secondary}
      </span>
    </div>
  );
}
