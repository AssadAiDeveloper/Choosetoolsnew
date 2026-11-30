#!/usr/bin/env node
/**
 * T7 guard: every locale must mirror en.json (same keys, same placeholders) and
 * must not silently fall back to English. A small allowlist covers values that
 * are legitimately identical (proper nouns, acronyms, loanwords).
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = ["ar", "de", "es", "fr", "hi", "id", "nl", "pt", "ru", "tr"];

// Keys whose value is the same in English and in the target language, or that
// must not be translated: acronyms, loanwords, proper nouns, example values.
const SAME_BY_DESIGN = new Set([
  "nav.pdf",
  "nav.blog",
  "nav.menu",
  "nav.image",
  "footer.blog",
  "footer.linkedin",
  "footer.facebook",
  "home.impact1n",
  "home.impact2n",
  "home.impact3n",
  "home.impact1u",
  "pdfToExcel.ocrStatus",
  "pdfToWord.ocrStatus",
  "pdfToExcel.page",
  "pdfToExcel.pagesLabel",
  "pdfToWord.page",
  "pdfToWord.pagesLabel",
  "tool.pages",
  "tool.format",
  // "Orientation", "Portrait" (fr) and "Margin (px)" (id) are the same word in
  // the target language, not a missing translation.
  "tool.orientation",
  "tool.portrait",
  "tool.marginPx",
  "tool.privacyLabel", // "Privacy" is the same word in Dutch

  "pdfEditor.text",
  "pdfEditor.font",
  "cv.linkedin",
  "cv.school",
  "cv.design",
  "cv.modern",
  "cv.minimal",
  "cv.photo",
  "cv.email",
  "cv.template",
  "tools.letter-generator.ui.date",
  "tools.id-card-generator.ui.photo",
  "tools.id-card-generator.ui.idPlaceholder",
  "tools.id-card-generator.ui.qrName",
  "breadcrumb.home",
  "pages.contact.title",
  "pages.contact.emailAddress",
  // Technical names/loanwords used unchanged in several locales.
  "toolUi.javascript",
  "toolUi.slug",
  "toolUi.filterSepia",
  "toolUi.filterInvert",
  "toolUi.filterContrast",
  "toolUi.regex",
  "toolUi.format",
  "toolUi.binaryToText",
  "toolUi.textToBinary",
  "toolUi.term",
  "toolUi.color",
]);

const SAME_BY_DESIGN_PATTERN = /^pages\.donate\.orgs\.[^.]+\.name$/;

const flatten = (obj, prefix = "", out = {}) => {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) flatten(value, path, out);
    else out[path] = value;
  }
  return out;
};

const placeholders = (value) => new Set(String(value).match(/\{[a-zA-Z0-9_]+\}/g) || []);

// Some values are arrays of paragraphs (rich text); compare them as one text.
const asText = (value) => (Array.isArray(value) ? value.join("\n") : value);
const isTextLeaf = (value) =>
  typeof value === "string" ||
  (Array.isArray(value) && value.every((part) => typeof part === "string"));

const en = flatten(JSON.parse(readFileSync(join(ROOT, "messages/en.json"), "utf8")));
const enKeys = Object.keys(en);

let failures = 0;
const fail = (message) => {
  console.error(`  FAIL ${message}`);
  failures++;
};

for (const locale of LOCALES) {
  const file = join(ROOT, "messages", `${locale}.json`);
  let data;
  try {
    data = flatten(JSON.parse(readFileSync(file, "utf8")));
  } catch (err) {
    fail(`${locale}: invalid JSON (${err.message})`);
    continue;
  }

  const keys = Object.keys(data);
  const missing = enKeys.filter((key) => !(key in data));
  const extra = keys.filter((key) => !(key in en));

  if (missing.length) fail(`${locale}: ${missing.length} missing key(s): ${missing.slice(0, 8).join(", ")}`);
  if (extra.length) fail(`${locale}: ${extra.length} unexpected key(s): ${extra.slice(0, 8).join(", ")}`);

  const untranslated = [];
  const placeholderMismatch = [];
  const empty = [];
  let localFailures = 0;
  const localFail = (message) => {
    fail(message);
    localFailures++;
  };

  for (const key of enKeys) {
    const source = en[key];
    const value = data[key];
    if (!isTextLeaf(value)) {
      if (value !== undefined) localFail(`${locale}: ${key} is not text`);
      continue;
    }
    const text = asText(value);
    const sourceText = asText(source);
    if (!text.trim()) {
      empty.push(key);
      continue;
    }

    const expected = placeholders(sourceText);
    const actual = placeholders(text);
    const samePlaceholders =
      expected.size === actual.size && [...expected].every((name) => actual.has(name));
    if (!samePlaceholders) placeholderMismatch.push(key);

    if (
      text === sourceText &&
      !SAME_BY_DESIGN.has(key) &&
      !SAME_BY_DESIGN_PATTERN.test(key)
    ) {
      untranslated.push(key);
    }
  }

  if (empty.length) localFail(`${locale}: ${empty.length} empty value(s): ${empty.slice(0, 8).join(", ")}`);
  if (placeholderMismatch.length) {
    localFail(`${locale}: placeholder mismatch: ${placeholderMismatch.slice(0, 8).join(", ")}`);
  }
  if (untranslated.length) {
    localFail(`${locale}: ${untranslated.length} value(s) identical to English: ${untranslated.slice(0, 12).join(", ")}`);
  }

  if (localFailures === 0 && !missing.length && !extra.length) {
    console.log(`  ok   ${locale}: ${keys.length} keys, placeholders intact, no English fallbacks`);
  }
}

// ── Audit item 8: duplicate / untranslated page titles ──────────────────────
// Fail the build when a tool/category title repeats inside one locale or is
// copied verbatim from English (the audit found 2 Dutch duplicates and one
// untranslated title each in Dutch, French and Portuguese).
console.log("\nPage titles (duplicates / English copies)");
const enRaw = JSON.parse(readFileSync(join(ROOT, "messages", "en.json"), "utf8"));
const checkOk = (name, ok, detail) => {
  if (ok) console.log(`  ok   ${name}`);
  else fail(`${name}${detail ? ` — ${detail}` : ""}`);
};
const titleNames = (m) => [
  ...Object.entries(m.categories || {}).map(([slug, v]) => ({ id: `category:${slug}`, name: v?.name })),
  ...Object.entries(m.tools || {}).map(([slug, v]) => ({ id: `tool:${slug}`, name: v?.name })),
].filter((x) => typeof x.name === "string" && x.name.trim());

// Product/format names that are identical in every language by design.
const TITLE_SAME_PATTERN = /^(base64|json|css|csv|xlsx|xml|html|pdf|jpg|png|webp|svg|qr|uuid|mt940|url|ip|ascii|sha|md5)$/i;

function duplicateTitles(items) {
  const seen = new Map();
  const dup = [];
  for (const { id, name } of items) {
    const key = name.trim().toLocaleLowerCase();
    if (seen.has(key)) dup.push(`${id} repeats ${seen.get(key)} ("${name}")`);
    else seen.set(key, id);
  }
  return dup;
}

for (const locale of LOCALES) {
  const m = JSON.parse(readFileSync(join(ROOT, "messages", `${locale}.json`), "utf8"));
  const items = titleNames(m);
  const dup = duplicateTitles(items);
  checkOk(`${locale}: no duplicate tool/category titles`, dup.length === 0, dup.slice(0, 4).join("; "));

  if (locale === "en") continue;
  const copied = items
    .filter(({ name, id }) => {
      const slug = id.split(":")[1];
      const source = enRaw.tools?.[slug]?.name ?? enRaw.categories?.[slug]?.name;
      return typeof source === "string" && name === source && !TITLE_SAME_PATTERN.test(name);
    })
    .map(({ id, name }) => `${id} ("${name}")`);
  checkOk(`${locale}: no tool/category title copied from English`, copied.length === 0, copied.slice(0, 4).join("; "));
}

// The two UI strings the audit saw in English on translated pages must stay keyed.
for (const locale of LOCALES) {
  const m = JSON.parse(readFileSync(join(ROOT, "messages", `${locale}.json`), "utf8"));
  const keys = ["tool.dropTitle", "tool.dropSingle", "tool.readGuide"];
  if (locale === "en") continue;
  const missing = keys.filter((k) => typeof get(m, k) !== "string" || !get(m, k).trim());
  checkOk(`${locale}: file-button and guide-link strings present`, missing.length === 0, missing.join(", "));
}
function get(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

if (failures > 0) {
  console.error(`\ntranslation checks failed: ${failures}`);
  process.exit(1);
}
console.log("\ntranslation checks passed.");
