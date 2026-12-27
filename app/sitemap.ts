import type { MetadataRoute } from "next";
import { publicOrigin, publicPages } from "@/lib/public/metadata";
import { getProgramGroups } from "@/lib/public/programs";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = publicOrigin();
  if (!origin) return [];

  const paths = new Set(Object.keys(publicPages));
  try {
    for (const group of await getProgramGroups()) {
      for (const program of group.programs) {
        paths.add(`/programs/${encodeURIComponent(program.slug)}`);
      }
    }
  } catch {
    console.error("Public program links could not be loaded for the sitemap.");
  }
  return Array.from(paths, path => ({ url: new URL(path, origin).href }));
}
