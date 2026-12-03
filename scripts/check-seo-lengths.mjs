#!/usr/bin/env node
/**
 * SEO metadata length guard.
 *
 * `seo-report.mjs` is the full per-locale report. This script makes the parts
 * that are already fixed non-regressable:
 *   - English tool/category/static descriptions stay within 70–160 chars.
 *   - English page titles stay at or under 60 chars.
 *   - no `keywords` meta tag is emitted (structured-data `keywords` is fine).
 * Non-English descriptions and blog titles still need native rewrites, so they
 * are counted and printed here but do not fail CI yet.
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = ["en", "ar", "de", "es", "fr", "hi", "id", "nl", "pt", "ru", "tr"];
const SITE_NAME = "ChooseTools";

let failures = 0;
const fail = (message) => {
  console.error(`  FAIL ${message}`);
  failures++;
};

function messages(locale) {
  return JSON.parse(readFileSync(join(ROOT, "messages", `${locale}.json`), "utf8"));
}

/** Tool/category/home/static pages — the pages whose English copy was rewritten. */
function corePages(locale) {
  const m = messages(locale);
  const prefix = locale === "en" ? "" : `/${locale}`;
  const pages = [{ url: prefix || "/", title: m.meta?.title || "", description: m.meta?.description || "" }];
  for (const [slug, value] of Object.entries(m.categories || {})) {
    pages.push({ url: `${prefix}/${slug}`, title: `${value.name} — ${SITE_NAME}`, description: value.desc || "" });
  }
  for (const [slug, value] of Object.entries(m.tools || {})) {
    pages.push({ url: `${prefix}/tool/${slug}`, title: `${value.name} — ${SITE_NAME}`, description: value.desc || "" });
  }
  for (const [slug, value] of Object.entries(m.pages || {})) {
    // Error/404 states are not indexable routes and carry short UI copy by design.
    if (slug === "notFound" || slug === "error") continue;
    if (!value || typeof value !== "object" || !value.title) continue;
    pages.push({ url: `${prefix}/pages/${slug}`, title: `${value.title} — ${SITE_NAME}`, description: value.description || value.desc || "" });
  }
  return pages.filter((p) => p.title && p.description);
}

console.log("SEO length guard (core pages)");
for (const locale of LOCALES) {
  const pages = corePages(locale);
  const short = pages.filter((p) => p.description.length < 70);
  const long = pages.filter((p) => p.description.length > 160);
  const titleLong = pages.filter((p) => p.title.length > 60);
  console.log(
    `  ${locale}: ${pages.length} pages, desc<70 ${short.length}, desc>160 ${long.length}, title>60 ${titleLong.length}`,
  );
  if (locale !== "en") continue; // native rewrites are still pending
  if (short.length) fail(`en: ${short.length} core description(s) under 70 chars: ${short.slice(0, 5).map((p) => p.url).join(", ")}`);
  if (long.length) fail(`en: ${long.length} core description(s) over 160 chars: ${long.slice(0, 5).map((p) => p.url).join(", ")}`);
  if (titleLong.length) fail(`en: ${titleLong.length} core title(s) over 60 chars: ${titleLong.slice(0, 5).map((p) => p.url).join(", ")}`);
}

// The keywords meta tag was removed from all page metadata. JSON-LD "keywords"
// is a different field and is intentionally allowed.
for (const file of ["app/[locale]/layout.tsx", "app/[locale]/blog/[slug]/page.tsx", "app/[locale]/guides/[slug]/page.tsx"]) {
  const src = readFileSync(join(ROOT, file), "utf8");
  if (/keywords:\s*\/\*\s*meta|<meta\s+name=["']keywords/i.test(src)) fail(`${file}: emits a keywords meta tag`);
}
console.log("  ok   no keywords meta tag in page metadata");

if (failures) {
  console.error(`\nSEO length checks failed: ${failures}`);
  process.exit(1);
}
console.log("\nSEO length checks passed (English core pages; other locales reported only).");
