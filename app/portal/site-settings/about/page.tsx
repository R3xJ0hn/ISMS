import { getSiteSettings } from "@/lib/site-settings/service";
import { SiteSettingsForm } from "../site-settings-form";
import { PortalFormPage } from "@/components/portal/page-header";

export default async function AboutSettingsPage() {
  const settings = await getSiteSettings();
  return (
    <PortalFormPage label="Site Settings" title="Manage About Us" description="Changes appear on the public About Us page."
      backHref="/portal/site-settings" backLabel="Back to Site Settings">
      <SiteSettingsForm section="about" settings={settings} />
    </PortalFormPage>
  );
}
