import type { Metadata } from "next";
import { SCHOOL, type SchoolBrand } from "./site";

// Canonical links must use the public deployment, never a request header or a preview URL.
export function publicOrigin(): string | undefined {
  const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  for (const value of [
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    productionHost && `https://${productionHost}`,
  ]) {
    if (!value || !URL.canParse(value)) continue;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) continue;
    if (/^(?:localhost\.?$|127\.|0\.0\.0\.0$|\[::1\]$)/i.test(url.hostname)) continue;
    return url.origin;
  }
}

export const publicPages = {
  "/": ({ schoolName, isDefault }: SchoolBrand) => ({
    title: schoolName,
    description: isDefault
      ? "Explore college programs and senior high school tracks at Datamex College of Saint Adeline in Meycauayan, Bulacan. Apply online or contact the campus."
      : `Explore academic programs at ${schoolName}, apply for admission, or contact the school.`,
  }),
  "/about": ({ schoolName }: SchoolBrand) => ({
    title: "About Us",
    description: `Learn about ${schoolName}, its mission, vision and academic programs.`,
  }),
  "/programs": ({ schoolName }: SchoolBrand) => ({
    title: "Academic Programs",
    description: `Explore the academic programs and courses offered by ${schoolName}.`,
  }),
  "/admission": ({ schoolName }: SchoolBrand) => ({
    title: "Admissions",
    description: `Apply to ${schoolName}, choose a program and review the documents needed for admission.`,
  }),
  "/branches": ({ schoolName }: SchoolBrand) => ({
    title: "School Branches",
    description: `Find ${schoolName} campus locations and branch contact details.`,
  }),
  "/contact": ({ schoolName }: SchoolBrand) => ({
    title: "Contact Us",
    description: `Find the address, phone number, email and office hours for ${schoolName}.`,
  }),
};

type PageInfo = { title: string; description: string };

export function publicMetadata(brand: SchoolBrand, ...args: [keyof typeof publicPages] | [`/programs/${string}`, PageInfo]): Metadata {
  const path = args[0];
  const { title, description } = args.length === 1 ? publicPages[args[0]](brand) : args[1];
  const origin = publicOrigin();
  const url = origin ? new URL(path, origin).href : undefined;
  const pageTitle = path === "/" ? brand.schoolName : `${title} | ${brand.schoolName}`;
  const useCampus = brand.isDefault && brand.logoUrl === SCHOOL.assets.logo;
  const imageUrl = useCampus ? SCHOOL.assets.campus : brand.logoUrl;
  const images = imageUrl ? [{ url: imageUrl, alt: `${brand.schoolName} ${useCampus ? "campus" : "logo"}` }] : [];
  return {
    title: { absolute: pageTitle },
    description,
    ...(url && { alternates: { canonical: url } }),
    openGraph: {
      type: "website",
      locale: "en_PH",
      siteName: brand.schoolName,
      title: pageTitle,
      description,
      url,
      images,
    },
    twitter: { card: useCampus ? "summary_large_image" : "summary", title: pageTitle, description, images },
  };
}
