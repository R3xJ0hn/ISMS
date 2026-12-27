import assert from "node:assert/strict";
import test from "node:test";
import * as site from "../lib/public/site";
import * as defaults from "../lib/site-settings/defaults";
import * as inputs from "../lib/site-settings/validation";
import * as image from "../lib/users/image";
import type * as uploader from "../lib/cloudinary";
import type * as profile from "../lib/users/profile-image";
import type * as service from "../lib/site-settings/service";
import { loadModule } from "./load-module";

const logoUrl = "https://res.cloudinary.com/example/image/upload/v1/isms/school-logos/example.png";

function fixture({ admin = true, failSave = false } = {}) {
  const updates: Partial<defaults.PublicSiteSettings>[] = [];
  const uploads: File[] = [];
  const deleted: string[] = [];
  const refreshed: string[] = [];
  const cloudinary = {
    CloudinaryUploadError: class extends Error {},
    async uploadSchoolLogo(file: File) {
      uploads.push(file);
      return { publicId: "example", secureUrl: logoUrl };
    },
    async deleteSchoolLogo(id: string) { deleted.push(id); },
  };
  const prisma = { siteSetting: {
    async upsert({ update }: { update: Partial<defaults.PublicSiteSettings> }) {
      if (failSave) throw Error("Simulated database error");
      updates.push(update);
    },
    findFirst: async () => null,
  } };
  const modules = {
    "server-only": {},
    "@/lib/cloudinary": cloudinary, "@/lib/prisma": { prisma }, "./image": image,
  };
  const profiles = loadModule<typeof profile>("../lib/users/profile-image.ts", modules, { File });
  const { updateBrandingSettings } = loadModule<typeof service>("../lib/site-settings/service.ts", {
    ...modules,
    "@/lib/users/profile-image": profiles,
    "@/lib/public/site": site,
    "./defaults": defaults,
    "./validation": inputs,
    "@/lib/auth": { requireAdmin() { if (!admin) throw Error("Forbidden"); } },
    react: { cache: (fn: unknown) => fn },
    "next/cache": { revalidatePath: (path: string) => refreshed.push(path) },
  });
  const form = new FormData();
  form.set("schoolName", "  STEM   Academy  ");
  return { save: () => updateBrandingSettings(form), form, updates, uploads, refreshed, deleted };
}

test("branding only replaces the name in default About copy and preserves all other content", () => {
  const settings = defaults.resolveSiteSettings({
    ...defaults.DEFAULT_SITE_SETTINGS, schoolName: "North Academy", contactEmail: "north@example.test", mission: "Our mission",
  });
  assert.equal(settings.contactEmail, "north@example.test");
  assert.equal(settings.mission, "Our mission");
  assert.equal(settings.aboutTitle, "About North Academy");
  assert.equal(settings.aboutIntro, defaults.DEFAULT_SITE_SETTINGS.aboutIntro.replace(site.SCHOOL.name, "North Academy"));
  assert.equal(settings.contactPhone, defaults.DEFAULT_SITE_SETTINGS.contactPhone);
  assert.equal(settings.contactAddress, defaults.DEFAULT_SITE_SETTINGS.contactAddress);
  assert.equal(settings.officialWebsiteUrl, defaults.DEFAULT_SITE_SETTINGS.officialWebsiteUrl);
  const custom = { ...settings, aboutTitle: "Our story", aboutIntro: "Our school opened in 1986." };
  assert.deepEqual(defaults.resolveSiteSettings(custom), custom);
  assert.deepEqual(defaults.resolveSiteSettings(defaults.DEFAULT_SITE_SETTINGS), defaults.DEFAULT_SITE_SETTINGS);
  assert.equal(site.schoolBrand(settings).logoUrl, "");
  assert.doesNotMatch(JSON.stringify(defaults.UNAVAILABLE_SITE_SETTINGS), /Datamex|stadeline|cloudinary/i);
  assert.equal(defaults.UNAVAILABLE_SITE_SETTINGS.contactEmail, "");
  assert.equal(site.schoolBrand({ schoolName: "", logoUrl: "" }).logoUrl, site.SCHOOL.assets.logo);
});

test("header subtitle can be sanitized, cleared or omitted without affecting the logo", async () => {
  const { form, save, updates } = fixture();
  form.set("schoolSubtitle", "x".repeat(121));
  assert.ok((await save()).fieldErrors?.schoolSubtitle);
  form.set("schoolSubtitle", "  Main   Campus  ");
  assert.equal((await save()).success, true);
  assert.equal(updates[0].schoolSubtitle, "Main Campus");
  assert.equal(updates[0].logoUrl, undefined);
  form.set("schoolSubtitle", "");
  assert.equal((await save()).success, true);
  assert.equal(updates[1].schoolSubtitle, "");
});

test("only admins can upload and branding updates never overwrite unrelated fields or trust a supplied URL", async () => {
  const denied = fixture({ admin: false });
  denied.form.set("image", new File(["data"], "school.png", { type: "image/png" }));
  await assert.rejects(denied.save, /Forbidden/);
  assert.equal(denied.uploads.length, 0);
  const { form, save, updates, refreshed } = fixture();
  form.set("logoUrl", "https://attacker.example/logo");
  form.set("image", new File([], "undefined"));
  assert.equal((await save()).success, true);
  assert.deepEqual({ ...updates[0] }, { schoolName: "STEM Academy" });
  assert.ok(refreshed.includes("/"));
  form.set("removeImage", "true");
  assert.equal((await save()).success, true);
  assert.equal(updates[1].logoUrl, "");
});

test("upload validates the form, stores the provider URL and rolls back an unused file on database failure", async () => {
  const file = new File(["data"], "school.png", { type: "image/png" });
  const { form, save, updates, uploads } = fixture();
  form.set("image", file);
  for (const invalid of [" ", "x".repeat(121)]) {
    form.set("schoolName", invalid);
    assert.ok((await save()).fieldErrors?.schoolName);
  }
  form.set("schoolName", "STEM Academy");
  form.set("removeImage", "true");
  assert.ok((await save()).fieldErrors?.logoUrl);
  assert.equal(uploads.length, 0);
  form.delete("removeImage");
  assert.equal((await save()).success, true);
  assert.equal(updates[0].logoUrl, logoUrl);
  const fail = fixture({ failSave: true });
  fail.form.set("image", file);
  assert.equal((await fail.save()).success, false);
  assert.deepEqual(fail.deleted, ["example"]);
});

test("Cloudinary rejects disguised files before contacting the provider", async () => {
  const cloud = loadModule<typeof uploader>("../lib/cloudinary.ts", {
    "server-only": {}, "node:crypto": {}, "@/lib/users/image": image,
  }, { File });
  await assert.rejects(cloud.uploadSchoolLogo(new File(["<svg/>"], "school.png", { type: "image/png" })), /JPEG, PNG, or WebP/);
});
