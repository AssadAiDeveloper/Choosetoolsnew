#!/usr/bin/env node
/**
 * Operator/author identity tests (A3).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");

let failures = 0;
const check = (ok, label) => { if (ok) console.log("  ok   " + label); else { console.error("  FAIL " + label); failures++; } };

const operator = read("src/lib/operator.ts");
check(/displayName:\s*"ChooseTools"/.test(operator), "displayName is ChooseTools");
for (const field of ["legalName", "address", "registrationNumber", "contactEmail"]) {
  check(new RegExp(`${field}:\\s*""`).test(operator), `${field} is an empty placeholder`);
}
const nextConfig = read("next.config.ts");
check(/missingOperatorDetails\(\)/.test(nextConfig), "build config warns on empty operator fields");
check(/console\.warn/.test(nextConfig), "next.config.ts emits a console warning");

const blog = read("src/lib/blog.ts");
check(/ARTICLE_AUTHOR.*from "\.\/operator"/.test(blog), "blog author comes from operator config");
const guidePage = read("app/[locale]/guides/[slug]/page.tsx");
check(/guide\.author === OPERATOR\.displayName/.test(guidePage), "guide JSON-LD uses the operator display name");
check(/@type.*Organization/.test(guidePage) && /name.*OPERATOR\.displayName/.test(guidePage), "guide page emits Organization JSON-LD");
const guideJson = JSON.parse(read("src/content/guides/en/check-file-tool-does-not-upload.json"));
check(guideJson.author === "ChooseTools", "guide author is ChooseTools");

// No visible operator name other than ChooseTools in translated UI copy.
for (const locale of readdirSync(join(ROOT, "messages")).filter((f) => f.endsWith(".json"))) {
  const raw = read(`messages/${locale}`);
  check(!/hoursmedia/i.test(raw), `${locale}: no hoursmedia in messages`);
}
for (const file of ["src/components/Footer.tsx", "src/components/StaticPage.tsx"]) {
  check(/OPERATOR/.test(read(file)), `${file} reads the operator config`);
}

// Render check when a dev server is available.
const BASE = process.env.GUIDE_BASE || "http://localhost:3000";
let html = "";
try {
  const res = await fetch(`${BASE}/guides/check-file-tool-does-not-upload`);
  html = await res.text();
} catch {
  console.log("  (server not reachable, skipping render check)");
}
if (html && html.includes("How to check that an online file tool")) {
  check(html.includes('"@type":"Organization"') && html.includes('"name":"ChooseTools"'), "rendered JSON-LD has Organization ChooseTools");
  check(html.includes("ChooseTools"), "rendered byline shows ChooseTools");
} else if (html) {
  console.log("  (guide is not rendered in this environment (draft/production); skipping render assertions)");
}

if (failures > 0) { console.error(`\nauthor tests failed: ${failures}`); process.exit(1); }
console.log("\nauthor tests passed.");
