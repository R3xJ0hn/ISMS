import { getPublicSiteSettings } from "@/lib/site-settings/service";
import { SchoolLogo } from "@/components/school-logo";
import { safeEmailHref } from "@/lib/public/contact-links";
import { SCHOOL, schoolBrand } from "@/lib/public/site";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { getCurrentSession } from "@/lib/auth";

import LoginForm from "./login-form";

export const metadata: Metadata = {
  title: "Sign In",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  const [session, settings] = await Promise.all([getCurrentSession(), getPublicSiteSettings()]);
  const brand = schoolBrand(settings);

  if (session) {
    redirect(session.emailVerified ? "/portal" : "/verify-email");
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#f8f4ea] text-[#17133c]">
      <section className="relative grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">

        <div className="relative hidden bg-primary text-white lg:block">
          <Image
            src={SCHOOL.assets.campus}
            alt={`${brand.fullName} campus`}
            fill
            className="object-cover opacity-35"
            sizes="52vw"
            priority
          />
          <div className="absolute inset-0 bg-linear-to-br from-primary via-primary/85 to-primary/10" />
          <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
            <Link
              href="/"
              className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-white/85 transition hover:text-white"
            >
              <ArrowLeft className="size-4" />
              Back to website
            </Link>

            <div className="max-w-xl">
              <div className="mb-8 flex items-center gap-4">
                <SchoolLogo src={brand.logoUrl} className="size-18 rounded-full bg-white p-2" />
                <div>
                  <p className="text-2xl font-black tracking-tight mb-3 [overflow-wrap:anywhere]">{brand.shortName.toUpperCase()}</p>
                  {brand.isDefault && (
                    <p className="text-sm font-semibold uppercase tracking-[0.22em] text-accent">
                      College of Saint Adeline
                    </p>
                  )}
                </div>
              </div>


              <h1 className="mt-20 text-xl font-black leading-tight tracking-tight xl:text-5xl">
                Student access starts here.
              </h1>
              <p className="mt-6 text-white/82 ">
                Sign in to continue to the {brand.fullName}
                student information management system.
              </p>
            </div>

            <p className="text-sm text-white/80">
              For account concerns, contact the registrar office.
            </p>
          </div>
        </div>

        <div className="relative flex items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-md">
            <Link
              href="/"
              className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-primary transition hover:text-secondary lg:hidden"
            >
              <ArrowLeft className="size-4" />
              Back to website
            </Link>

            <div className="rounded-xl border border-white/80 bg-white/90 p-6 shadow-2xl shadow-primary/10 backdrop-blur sm:p-8">
              <div className="mb-8 text-center">
                <div className="mx-auto mb-5 grid size-20 place-items-center rounded-md bg-primary">
                  <SchoolLogo src={brand.logoUrl} className="size-14 rounded-full bg-white p-2" />
                </div>
                <p className="font-semibold text-primary [overflow-wrap:anywhere] lg:hidden">{brand.schoolName}</p>
                <h2 className="mt-3 text-xl font-black tracking-tight">
                  Welcome back
                </h2>
                <p className=" text-sm leading-6 text-gray-500">
                  Enter your portal credentials to continue.
                </p>
              </div>

              <LoginForm helpHref={safeEmailHref(settings.contactEmail) || "/contact"} />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
