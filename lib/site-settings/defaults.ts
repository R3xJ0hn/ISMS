import { SCHOOL, schoolBrand } from "@/lib/public/site";

export type PublicSiteSettings = {
  schoolName: string;
  schoolSubtitle: string;
  logoUrl: string;
  aboutTitle: string;
  aboutIntro: string;
  mission: string;
  vision: string;
  contactIntro: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  officeHours: string;
  mapUrl: string;
  facebookUrl: string;
  officialWebsiteUrl: string;
};

export function schoolIntroduction(fullName: string) {
  return `We take pride in offering specialized academic programs designed to prepare students for real-world success. Though focused in scope, our programs are thoughtfully crafted to meet industry standards and equip learners with practical skills, technical competence, and professional confidence. Our passionate and experienced faculty members go beyond traditional teaching they mentor, guide, and inspire students to reach their full potential. With a supportive and dynamic learning environment, we ensure that every student receives personalized attention and meaningful educational experiences. At ${fullName}, we don’t just educate—we empower. We prepare our students to stand out, adapt, and thrive in today’s competitive and ever-evolving professional landscape.`;
}

// Keep the site's existing information until an administrator saves settings.
export const DEFAULT_SITE_SETTINGS: PublicSiteSettings = {
  schoolName: SCHOOL.siteName,
  schoolSubtitle: "",
  logoUrl: "",
  aboutTitle: `About ${SCHOOL.name}`,
  aboutIntro: schoolIntroduction(SCHOOL.name),
  mission: "",
  vision: "",
  contactIntro: "Contact our team for admission inquiries, program information, and campus assistance.",
  contactEmail: SCHOOL.contact.email,
  contactPhone: SCHOOL.contact.phone,
  contactAddress: SCHOOL.contact.address,
  officeHours: "",
  mapUrl: SCHOOL.contact.map,
  facebookUrl: SCHOOL.contact.facebook,
  officialWebsiteUrl: SCHOOL.contact.officialWebsite,
};

/** Substitute the school name in the original About text, leaving admin content and contacts alone. */
export function resolveSiteSettings(saved: PublicSiteSettings): PublicSiteSettings {
  const { schoolName, fullName } = schoolBrand(saved);
  const settings = { ...saved, schoolName };
  for (const key of ["aboutTitle", "aboutIntro"] as const) {
    if (settings[key].toLowerCase() === DEFAULT_SITE_SETTINGS[key].toLowerCase()) {
      settings[key] = settings[key].replace(new RegExp(SCHOOL.name, "i"), () => fullName);
    }
  }
  return settings;
}

// A failed read cannot tell us which school owns this installation.
export const UNAVAILABLE_SITE_SETTINGS: PublicSiteSettings = {
  ...DEFAULT_SITE_SETTINGS,
  schoolName: "School Portal",
  aboutTitle: "About Us",
  aboutIntro: "School information is temporarily unavailable. Please try again later.",
  contactEmail: "",
  contactPhone: "",
  contactAddress: "",
  mapUrl: "",
  facebookUrl: "",
  officialWebsiteUrl: "",
};
