import Image from "next/image";
import { GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";

/** Decorative beside the school name. Preserve the full mark, including non-square logos. */
export function SchoolLogo({ src, className }: { src?: string | null; className?: string }) {
  const style = cn("size-10 shrink-0 object-contain", className);
  return src
    ? <Image alt="" src={src} width={128} height={128} unoptimized={src.startsWith("blob:")} className={style} />
    : <GraduationCap aria-hidden="true" className={cn("text-primary", style)} />;
}

export function SchoolIdentity({ name, subtitle, logoUrl, compact = false }: {
  name: string; subtitle?: string; logoUrl?: string | null; compact?: boolean;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2 sm:gap-3">
      <SchoolLogo src={logoUrl} className={compact ? "size-9 sm:size-12" : "size-11 sm:size-14"} />
      <span className="min-w-0 border-l-4 border-amber-400 pl-2 text-left sm:pl-4">
        <span title={name} className={cn("block text-base font-bold leading-tight text-[#302b70] sm:text-xl dark:text-accent-foreground", compact ? "truncate" : "line-clamp-2 [overflow-wrap:anywhere]")}>{name}</span>
        {subtitle && <span title={subtitle} className="mt-0.5 block truncate text-xs leading-tight text-slate-600 sm:text-sm dark:text-muted-foreground">{subtitle}</span>}
      </span>
    </span>
  );
}
