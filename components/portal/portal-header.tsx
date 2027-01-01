"use client";

import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

type HeaderContent = {
  title: string;
  description: string;
  children?: ReactNode;
  inlineActions?: boolean;
  backHref?: string;
  backLabel?: string;
};
type HeaderEntry = HeaderContent & { owner: string; pathname: string; token: symbol };
type HeaderRegistration = {
  pathname: string;
  register: (owner: string, pathname: string, content: HeaderContent) => () => void;
};
const RegistrationContext = createContext<HeaderRegistration | null>(null);
const ContentContext = createContext<HeaderEntry | null>(null);

/** Administrative pages supply content; the layout supplies its single shared header. */
export function PortalHeaderProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/portal";
  const [entry, setEntry] = useState<HeaderEntry | null>(null);
  const register = useCallback((owner: string, pagePath: string, content: HeaderContent) => {
    const token = Symbol("portal-page-header");
    setEntry({ ...content, owner, pathname: pagePath, token });
    // A delayed cleanup from the previous page must not clear the next page's title.
    return () => setEntry((current) => current?.token === token ? null : current);
  }, []);
  const registration = useMemo(() => ({ pathname, register }), [pathname, register]);
  return (
    <RegistrationContext.Provider value={registration}>
      <ContentContext.Provider value={entry?.pathname === pathname ? entry : null}>
        {children}
      </ContentContext.Provider>
    </RegistrationContext.Provider>
  );
}

export function PortalHeader() {
  const content = useContext(ContentContext);
  const headerRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const header = headerRef.current;
    const container = header?.parentElement;
    if (!header || !container) return;

    // Page-level sticky content must follow the toolbar even when its actions or title wrap.
    const measure = () => container.style.setProperty("--portal-header-height", `${header.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header, { box: "border-box" });
    return () => {
      observer.disconnect();
      container.style.removeProperty("--portal-header-height");
    };
  }, []);
  return (
    <header ref={headerRef} data-portal-header className="sticky top-0 z-30 flex min-h-20 shrink-0 flex-wrap items-center gap-x-3 gap-y-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm md:px-6">
      <div className="flex shrink-0 items-center gap-3 self-start pt-1">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="h-5 data-[orientation=vertical]:h-5" />
        {content?.backHref && <Button asChild size="icon-sm" variant="ghost">
          <Link href={content.backHref} aria-label={content.backLabel ?? "Back"} title={content.backLabel ?? "Back"}><ArrowLeft aria-hidden="true" /></Link>
        </Button>}
      </div>
      <div className={content?.inlineActions && content.backHref ? "min-w-0 flex-1 basis-32" : "min-w-0 flex-1 basis-40"}>
        <h1 className="truncate text-base font-semibold tracking-tight text-foreground md:text-lg" title={content?.title}>{content?.title ?? "Portal"}</h1>
        {content?.description && <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted-foreground" title={content.description}>{content.description}</p>}
      </div>
      {content?.children && <div key={content.owner} data-portal-header-actions className={content.inlineActions
        ? "ml-auto flex shrink-0 items-center gap-2"
        : "flex w-full min-w-0 flex-wrap items-center gap-2 border-t border-border/60 pt-3 lg:ml-auto lg:w-auto lg:max-w-[45%] lg:border-0 lg:pt-0 [&>div]:min-w-0 [&>div]:flex-wrap"}>{content.children}</div>}
    </header>
  );
}

/** The classroom layout has no registration provider and retains its inline heading. */
export function PortalPageHeading({ label, title, description, children, inlineActions, backHref, backLabel }: HeaderContent & { label?: ReactNode }) {
  const registration = useContext(RegistrationContext);
  const owner = useId();
  // App Router keys page segments. Retained outgoing pages keep their original path.
  const [pagePath] = useState(() => registration?.pathname);
  const register = registration?.register;
  useLayoutEffect(() => {
    if (!register || !pagePath) return;
    return register(owner, pagePath, { title, description, children, inlineActions, backHref, backLabel });
  }, [register, owner, pagePath, title, description, children, inlineActions, backHref, backLabel]);
  if (registration) return null;
  return (
    <section className="flex flex-col gap-2">
      {backHref && <Button asChild variant="outline" className="mb-4 w-fit"><Link href={backHref}><ArrowLeft aria-hidden="true" />{backLabel ?? "Back"}</Link></Button>}
      {label && <p className="text-sm font-medium text-muted-foreground">{label}</p>}
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal text-foreground">{title}</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    </section>
  );
}
