import type { MetadataRoute } from "next";
import { publicOrigin } from "@/lib/public/metadata";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = publicOrigin();
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/portal/" },
    ...(origin && { sitemap: `${origin}/sitemap.xml` }),
  };
}
