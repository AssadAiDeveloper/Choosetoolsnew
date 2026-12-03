#!/usr/bin/env node
/**
 * A2/B4 — middleware routing tests.
 *
 * Tests the pure redirect helpers directly, then statically verifies the
 * middleware keeps explicit locale prefixes authoritative. A live HTTP test
 * with `NEXT_LOCALE=ar` is recorded in AUDIT_FIX_REPORT.md.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, ".tmp-routing-redirects");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

execFileSync(
  process.execPath,
  [
    join(ROOT, "node_modules/typescript/bin/tsc"),
    join(ROOT, "src/lib/routingRedirects.ts"),
    "--ignoreConfig",
    "--module", "esnext",
    "--target", "es2022",
    "--moduleResolution", "bundler",
    "--skipLibCheck",
    "--outDir", OUT,
  ],
  { cwd: ROOT, stdio: "pipe" }
);

const helperPath = join(OUT, "lib/routingRedirects.js").replace(/\\/g, "/");
const source = readFileSync(helperPath, "utf8");
writeFileSync(helperPath, source.replace(/from "\.\.\/i18n\/routing"/g, 'from "../i18n/routing.js"') + "\n");

const { hasExplicitLocale, legacyRedirect } = await import(
  "file://" + helperPath + `?t=${Date.now()}`
);

let failures = 0;
const check = (name, condition, detail) => {
  if (condition) console.log(`  ok   ${name}`);
  else {
    failures++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
};

console.log("A2 — legacy 301 target computation");
const locales = ["", "/en", "/ar", "/es", "/nl", "/fr", "/de", "/ru", "/hi", "/id", "/tr", "/pt"];
for (const prefix of locales) {
  for (const kind of ["pdf", "blog"]) {
    check(`${prefix}/${kind}/protect-pdf -> unlock-pdf`,
      legacyRedirect(`${prefix}/${kind}/protect-pdf`) === `${prefix}/${kind}/unlock-pdf`);
  }
}
check("unrelated slug is untouched", legacyRedirect("/pdf/unlock-pdf") === null);
check("trailing slash is handled", legacyRedirect("/ar/blog/protect-pdf/") === "/ar/blog/unlock-pdf");

console.log("\nB4 — explicit locale detection");
for (const path of ["/en/text/cv-builder", "/ar/text/cv-builder", "/de/pdf/unlock-pdf"]) {
  check(`${path} is explicit`, hasExplicitLocale(path));
}
for (const path of ["/text/cv-builder", "/blog/unlock-pdf", "/english/page"]) {
  check(`${path} is not explicit`, !hasExplicitLocale(path));
}

console.log("\nMiddleware wiring");
const middleware = readFileSync(join(ROOT, "middleware.ts"), "utf8");
check("explicit locales use the always-prefix middleware", /hasExplicitLocale\(pathname\).*explicitLocaleIntl\(request\)/s.test(middleware));
check("explicit-prefix middleware sets localePrefix: always", /localePrefix:\s*"always"/.test(middleware));
check("no /en -> / temporary redirect remains", !/308/.test(middleware));
check("legacy targets use HTTP 301", /NextResponse\.redirect\(target,\s*301\)/.test(middleware));
const banner = readFileSync(join(ROOT, "src/components/LanguageSuggestionBanner.tsx"), "utf8");
check(
  "dismissible language banner exists",
  /ct-lang-banner-dismissed/.test(banner) &&
    /aria-label=\{t\("dismissLanguage"\)\}/.test(banner) &&
    /localStorage\.getItem\(STORAGE_KEY\)/.test(banner),
);

rmSync(OUT, { recursive: true, force: true });
if (failures > 0) {
  console.error(`\nmiddleware tests failed: ${failures}`);
  process.exit(1);
}
console.log("\nmiddleware tests passed.");
