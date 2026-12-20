import { getSiteSettings } from "@/lib/site-settings/service";
import { SiteSettingsForm } from "../site-settings-form";
import { PortalFormPage } from "@/components/portal/page-header";

export default async function ContactSettingsPage() {
  const settings = await getSiteSettings();
  return (
    <PortalFormPage label="Site Settings" title="Manage Contact" description="Changes update the Contact page and shared website contact details."
      backHref="/portal/site-settings" backLabel="Back to Site Settings">
      <SiteSettingsForm section="contact" settings={settings} />
    </PortalFormPage>
  );
}
