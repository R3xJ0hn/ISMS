import assert from "node:assert/strict";
import test from "node:test";
import * as site from "../lib/public/site";
import type * as publicMetadata from "../lib/public/metadata";
import type * as sitemapRoute from "../app/sitemap";
import type * as robotsRoute from "../app/robots";
import { loadModule } from "./load-module";

const defaultBrand = site.schoolBrand({ schoolName: "", logoUrl: "" });

function searchRoutes(env: Record<string, string>, slugs: string[] = []) {
  const metadata = loadModule<typeof publicMetadata>("../lib/public/metadata.ts", {
    "./site": site,
  }, { process: { env }, URL });
  const modules = {
    "@/lib/public/metadata": metadata,
    "@/lib/public/programs": {
      getProgramGroups: async () => [{ programs: slugs.map(slug => ({ slug })) }],
    },
  };
  return {
    ...metadata,
    sitemap: loadModule<typeof sitemapRoute>("../app/sitemap.ts", modules, { URL }).default,
    robots: loadModule<typeof robotsRoute>("../app/robots.ts", modules).default,
  };
}

test("the public site title and canonical links use the configured school domain", () => {
  const routes = searchRoutes({
    APP_URL: "https://school.example.org/?tracking=1",
    VERCEL_PROJECT_PRODUCTION_URL: "school.example.net",
  });
  const home = routes.publicMetadata(defaultBrand, "/");
  assert.ok(home.title && typeof home.title === "object" && "absolute" in home.title);
  assert.equal(home.title.absolute, "Datamex Meycauayan");
  assert.equal(home.alternates?.canonical, "https://school.example.org/");
  assert.equal(home.openGraph?.siteName, "Datamex Meycauayan");
  assert.equal(routes.publicMetadata(defaultBrand, "/contact").alternates?.canonical, "https://school.example.org/contact");
  assert.equal(routes.robots().sitemap, "https://school.example.org/sitemap.xml");
});

test("development, invalid and preview-only settings never publish misleading canonical URLs", async () => {
  for (const APP_URL of ["", "invalid", "http://localhost:3000", "https://127.0.0.1", "https://user:pass@example.org"]) {
    const routes = searchRoutes({ APP_URL, VERCEL_URL: "preview.example.com" });
    assert.equal(routes.publicMetadata(defaultBrand, "/").alternates, undefined);
    assert.equal(routes.robots().sitemap, undefined);
    assert.equal((await routes.sitemap()).length, 0);
  }
});

test("the sitemap includes only public pages and distinct public programs", async () => {
  const routes = searchRoutes({ VERCEL_PROJECT_PRODUCTION_URL: "school.example.org" }, ["program-one", "program-one"]);
  const entries = await routes.sitemap();
  assert.deepEqual(Array.from(entries, entry => entry.url).sort(),
    ["/", "/about", "/admission", "/branches", "/contact", "/programs", "/programs/program-one"]
      .map(path => "https://school.example.org" + path));
});

test("each public page and program uses the school's name and uploaded logo without the default campus", () => {
  const routes = searchRoutes({ APP_URL: "https://school.example.org" });
  const brand = site.schoolBrand({ schoolName: "River City Academy", logoUrl: "https://res.cloudinary.com/demo/image/upload/logo.png" });
  const pages = Object.keys(routes.publicPages) as (keyof typeof routes.publicPages)[];
  for (const page of [
    ...pages.map(path => routes.publicMetadata(brand, path)),
    routes.publicMetadata(brand, "/programs/arts", { title: "Arts", description: "Program overview" }),
  ]) {
    assert.equal(page.openGraph?.siteName, brand.schoolName);
    assert.ok(JSON.stringify(page.title).includes(brand.schoolName));
    assert.ok(JSON.stringify(page.twitter).includes(brand.logoUrl));
    assert.doesNotMatch(JSON.stringify(page), /datamex|meycauayan/i);
  }
  const withoutLogo = site.schoolBrand({ schoolName: brand.schoolName, logoUrl: "" });
  assert.equal(withoutLogo.logoUrl, "");
  assert.equal(JSON.stringify(routes.publicMetadata(withoutLogo, "/").openGraph?.images), "[]");
});
