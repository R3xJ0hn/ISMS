import { SchoolLogo } from "@/components/school-logo";
import { schoolIntroduction } from "@/lib/site-settings/defaults";
import { getSchoolBrand } from "@/lib/site-settings/service";
import { SCHOOL } from "@/lib/public/site";
import { publicMetadata, publicOrigin, publicPages } from "@/lib/public/metadata";
import CoreValuesSection from "@/components/public/core-values";
import Hero from "@/components/public/hero";
import SchoolBranches from "@/components/public/school-branches";
import SchoolLife from "@/components/public/school-life";
import { getProgramGroups } from "@/lib/public/programs";
import Image from "next/image";
import Link from "next/link";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return publicMetadata(await getSchoolBrand(), "/");
}

export default async function HomePage() {
  const [programGroups, brand] = await Promise.all([getProgramGroups(), getSchoolBrand()]);
  const origin = publicOrigin();
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: brand.schoolName,
    alternateName: brand.isDefault ? "Datamex College of Saint Adeline Meycauayan" : undefined,
    image: brand.logoUrl || undefined,
    url: origin && `${origin}/`,
    inLanguage: "en-PH",
    description: publicPages["/"](brand).description,
  };

  return (
    <>
      {origin && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(website).replace(/</g, "\\u003c") }}
        />
      )}
      <Hero brand={brand} />

      {/* BANNER SECTION */}
      <section className="relative bg-white py-20 w-screen overflow-hidden">
        <div className="relative rounded-xl">
          {/* Banner Image */}
          <Image
            src={SCHOOL.assets.banner}
            alt={`${brand.fullName} in Meycauayan, Bulacan`}
            width={1600}
            height={500}
            className="w-11/12 object-cover  mx-auto shadow-lg hover:scale-102 transition-transform duration-300"
            priority
          />
        </div>
      </section>

      {/* WHY SECTION */}
      <section className="w-full bg-white pb-20">
        <h1 className="text-4xl font-bold text-center mb-12 text-gray-900">
          Why {brand.fullName}?
        </h1>

        <div className="grid grid-cols-1 lg:grid-cols-2 w-10/12 mx-auto border border-primary rounded-xl overflow-hidden shadow-lg">
          <div className="bg-primary text-white px-8 md:px-16  items-center p-10">
            <h3 className="text-2xl font-bold mb-5 uppercase">
              At {brand.fullName}
            </h3>
            <p className="text-lg text-justify max-w-4xl mx-auto leading-relaxed ">
              {schoolIntroduction(brand.fullName)}
            </p>
          </div>

          <div className="relative w-full h-64 lg:h-auto p-5">
            <Image
              src={SCHOOL.assets.campus}
              alt={`${brand.schoolName} campus`}
              fill
              className="object-cover"
            />
          </div>
        </div>
      </section>

      <CoreValuesSection schoolName={brand.fullName} />

      <SchoolLife schoolName={brand.shortName} />

      {/* COURSE OFFER */}
      <section className="relative overflow-hidden py-7 bg-gray-100 ">
        {/* subtle background */}
        <div className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-black/5 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-black/5 blur-3xl" />

        {/* 11/12 width container */}
        <div className="mx-auto w-11/12 max-w-6xl">
          {/* HEADER (same structure as original) */}
          <div className="text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {brand.abbreviation.toUpperCase()} PROGRAMS
            </h2>

            <p className="mx-auto mt-3 inline-flex rounded-full border bg-secondary text-white px-5 py-2 text-sm font-semibold tracking-wide">
              YOUR PATH TO SUCCESS STARTS HERE
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-3">
            {programGroups.map((group) => (
              <div key={group.title} className="group rounded-2xl border bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold">{group.title}</h3>
                    <p className="mt-1 text-xs text-gray-500">{group.description}</p>
                  </div>
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-white transition group-hover:scale-105">
                    <group.icon />
                  </div>
                </div>
                <div className="mt-5 h-px w-full bg-gray-100" />
                <ul className="mt-5 space-y-3 text-sm text-gray-700">
                  {group.programs.map((program) => (
                    <li key={program.slug}>
                      <Link
                        href={`/programs/${program.slug}`}
                        className="flex gap-3 rounded-sm transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                      >
                        <span aria-hidden="true" className="mt-1 h-2 w-2 shrink-0 rounded-full bg-black" />
                        <span>
                          <span className="underline decoration-gray-300 underline-offset-4">{program.title}</span>
                          {program.note && <span className="mt-1 block text-xs text-gray-500">{program.note}</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

    <section className="w-full bg-white">
      {/* top thick bar */}
      <div className="h-10 w-full bg-primary" />

      {/* content area */}
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="relative rounded-sm bg-white">
          <div className="mx-auto max-w-4xl">
            <div className="flex items-center gap-4">
              <SchoolLogo src={brand.logoUrl} className="size-14" />
              <div className="leading-tight">
                <div className="flex items-baseline gap-3">
                  <h2 className="text-3xl font-extrabold tracking-tight text-primary [overflow-wrap:anywhere]">
                    {brand.shortName.toUpperCase()}
                  </h2>
                </div>
                {brand.isDefault && (
                  <p className="mt-1 text-xs font-semibold tracking-[0.22em] text-secondary">
                    COLLEGE OF SAINT ADELINE
                  </p>
                )}
              </div>
            </div>

            <div className="mt-10 max-w-2xl">
              <h3 className="text-base font-semibold text-secondary uppercase tracking-wide">
                Are you ready to embark on your academic journey?
              </h3>

              <p className="mt-8  leading-7 ">
                We encourage you to connect with us through our Facebook pages
                or contact your preferred branch directly for any enrollment
                inquiries. If you do not have any further questions, we invite
                you to apply today.
              </p>

              <p className="mt-8  leading-7 ">
                Your future starts here, and we are eager to assist you every
                step of the way.
              </p>

              {/* Button aligned under the text block */}
              <div className="mt-12">
                <Link
                  href="/admission"
                  className="inline-flex items-center justify-center bg-secondary px-16 py-4 text-sm font-semibold uppercase tracking-widest text-white transition
                             hover:bg-marron focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
                >
                  Apply Now
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* bottom thick bar */}
      <div className="h-10 w-full bg-primary" />
    </section>

      <SchoolBranches />
    </>
  );
}

