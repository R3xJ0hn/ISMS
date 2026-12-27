import type { Metadata } from "next";
import { connection } from "next/server";
import { Geist, Geist_Mono, Figtree } from "next/font/google";
import { SiteAnalytics } from "@/components/site-analytics";
import { getSchoolBrand } from "@/lib/site-settings/service";
import { PostHogProvider } from "./providers";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-sans" });

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const { schoolName, logoUrl } = await getSchoolBrand();
  return {
    title: { default: schoolName, template: `%s | ${schoolName}` },
    applicationName: schoolName,
    description: `Student and staff portal for ${schoolName}.`,
    ...(logoUrl && { icons: { icon: logoUrl, apple: logoUrl } }),
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-PH" className={figtree.variable}>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased w-screen bg-gray-50 overflow-x-hidden`}
      >
        <PostHogProvider>
          {children}
        </PostHogProvider>
        <SiteAnalytics />
      </body>
    </html>
  );
}
