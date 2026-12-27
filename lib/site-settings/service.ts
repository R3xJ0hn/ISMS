import { cache } from "react";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { CloudinaryUploadError, deleteSchoolLogo, uploadSchoolLogo } from "@/lib/cloudinary";
import { prisma } from "@/lib/prisma";
import { schoolBrand } from "@/lib/public/site";
import { parseProfileImageInput } from "@/lib/users/profile-image";
import { DEFAULT_SITE_SETTINGS, resolveSiteSettings, UNAVAILABLE_SITE_SETTINGS, type PublicSiteSettings } from "./defaults";
import { parseAboutSettings, parseBrandingSettings, parseContactSettings, safeExternalUrl, type SiteSettingsFormState } from "./validation";

const publicSettingsSelect = {
  schoolName: true,
  schoolSubtitle: true,
  logoUrl: true,
  aboutTitle: true,
  aboutIntro: true,
  mission: true,
  vision: true,
  contactIntro: true,
  contactEmail: true,
  contactPhone: true,
  contactAddress: true,
  officeHours: true,
  mapUrl: true,
  facebookUrl: true,
  officialWebsiteUrl: true,
} as const;

const readSettings = cache(async (): Promise<PublicSiteSettings> => {
  const settings = await prisma.siteSetting.findUnique({ where: { id: 1 }, select: publicSettingsSelect });
  if (!settings) return { ...DEFAULT_SITE_SETTINGS };
  const logoUrl = safeExternalUrl(settings.logoUrl);
  return resolveSiteSettings({
    ...settings,
    logoUrl: logoUrl.startsWith("https://res.cloudinary.com/") ? logoUrl : "",
    mapUrl: safeExternalUrl(settings.mapUrl),
    facebookUrl: safeExternalUrl(settings.facebookUrl),
    officialWebsiteUrl: safeExternalUrl(settings.officialWebsiteUrl),
  });
});

/** Public fields only, deduplicated within a request without persisting stale settings. */
export const getPublicSiteSettings = cache(async (): Promise<PublicSiteSettings> => {
  try {
    return await readSettings();
  } catch {
    console.error("Unable to load public site settings.");
    return { ...UNAVAILABLE_SITE_SETTINGS };
  }
});

export async function getSiteSettings(): Promise<PublicSiteSettings> {
  await requireAdmin();
  return readSettings();
}

export async function getSchoolBrand() {
  return schoolBrand(await getPublicSiteSettings());
}

const sectionLabels = { branding: "School branding", about: "About Us", contact: "Contact" };
type Section = keyof typeof sectionLabels;

async function saveSettings(data: Partial<PublicSiteSettings>, section: Section): Promise<SiteSettingsFormState> {
  try {
    // A single partial upsert preserves the other section, including concurrent edits.
    await prisma.siteSetting.upsert({
      where: { id: 1 },
      create: { id: 1, ...DEFAULT_SITE_SETTINGS, ...data },
      update: data,
    });
  } catch {
    console.error("Unable to save site settings.");
    return { success: false, message: "Unable to save site settings. Please try again." };
  }
  revalidatePath("/", "layout");
  return { success: true, message: `${sectionLabels[section]} settings updated successfully.` };
}

export async function updateBrandingSettings(formData: FormData): Promise<SiteSettingsFormState> {
  await requireAdmin();
  const parsed = parseBrandingSettings(formData);
  if (!parsed.success) return parsed;
  const image = parseProfileImageInput(formData);
  if (!image.success) return { success: false, message: image.message, fieldErrors: { logoUrl: image.message } };
  if (!image.file) {
    return saveSettings({ ...parsed.data, ...(image.remove && { logoUrl: "" }) }, "branding");
  }

  let upload;
  try {
    upload = await uploadSchoolLogo(image.file);
  } catch (error) {
    const message = error instanceof CloudinaryUploadError ? error.message : "Unable to upload the school logo. Please try again.";
    return { success: false, message, fieldErrors: { logoUrl: message } };
  }
  const saved = await saveSettings({ ...parsed.data, logoUrl: upload.secureUrl }, "branding");
  if (!saved.success) {
    // A database timeout may hide a committed update. Only roll back a confirmed unused upload.
    try {
      const used = await prisma.siteSetting.findFirst({ where: { logoUrl: upload.secureUrl }, select: { id: true } });
      if (!used) await deleteSchoolLogo(upload.publicId);
    } catch { /* Keep the logo if its use is uncertain. */ }
  }
  return saved;
}

export async function updateAboutSettings(formData: FormData): Promise<SiteSettingsFormState> {
  await requireAdmin();
  const parsed = parseAboutSettings(formData);
  return parsed.success ? saveSettings(parsed.data, "about") : parsed;
}

export async function updateContactSettings(formData: FormData): Promise<SiteSettingsFormState> {
  await requireAdmin();
  const parsed = parseContactSettings(formData);
  return parsed.success ? saveSettings(parsed.data, "contact") : parsed;
}
