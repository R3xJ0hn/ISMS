import { PortalPageHeader } from "@/components/portal/page-header";
import { getSiteSettings } from "@/lib/site-settings/service";
import { SiteSettingsForm } from "./site-settings-form";

const sections = [
  { id: "branding", title: "Branding" },
  { id: "about", title: "About Us" },
  { id: "contact", title: "Contact" },
] as const;

export default async function SiteSettingsPage() {
  const settings = await getSiteSettings();

  return (
    <main className="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6">
      <PortalPageHeader label="Website" title="Site Settings" description="Manage your school’s identity and public information. Save each section separately." />
      <div className="w-full max-w-5xl space-y-8">
        {sections.map(({ id, title }) => (
          <section key={id} id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-36 space-y-4 border-t pt-6">
            <h2 id={`${id}-heading`} className="text-xl font-semibold tracking-tight">{title}</h2>
            <SiteSettingsForm section={id} settings={settings} />
          </section>
        ))}
      </div>
    </main>
  );
}
