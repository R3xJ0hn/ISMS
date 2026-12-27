import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  async redirects() {
    return ["branding", "about", "contact"].map((section) => ({
      source: `/portal/site-settings/${section}`,
      destination: `/portal/site-settings#${section}`,
      permanent: false,
    }));
  },
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {
    "/portal/grades/pdf": [
      "./private/fonts/calibri{,b}.ttf",
      "./node_modules/@fontsource/roboto-condensed/files/roboto-condensed-latin-{400,700}-normal.woff",
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
  turbopack: {
    root,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
