#!/usr/bin/env node
/**
 * B2 guard: no unproven ATS / applicant-tracking claims in CV copy.
 *
 * The CV PDF now contains real, selectable, Arabic-capable text. Until that
 * behaviour is independently verified for a given claim, do not describe the
 * export as ATS-friendly, ATS-compatible, or readable by applicant-tracking
 * systems in any locale.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const BANNED = [
  /\bATS\b/i,
  /applicant[\s-]?tracking/i,
  /Bewerbertracking/i,
  /sistemas?\s+de\s+seguimiento\s+de\s+candidatos/i,
  /syst[eè]mes?\s+de\s+suivi\s+des\s+candidatures/i,
  /आवेदक[\s-]?ट्रैकिंग/u,
  /sistem\s+pelacak\s+pelamar/i,
  /sistemen?\s+voor\s+het\s+volgen\s+van\s+sollicitanten/i,
  /sistemas?\s+de\s+gest[aã]o\s+de\s+candidaturas/i,
  /систем[ы]?\s+отслеживания\s+кандидатов/iu,
  /Başvuru\s+takip\s+sistemleri/iu,
  /أنظمة\s+تتبع\s+المتقدمين/u,
];

const files = [];

for (const locale of ["ar", "de", "en", "es", "fr", "hi", "id", "nl", "pt", "ru", "tr"]) {
  files.push(join(ROOT, "messages", `${locale}.json`));
  files.push(join(ROOT, "src", "content", "blog", locale, "cv-builder.json"));
}
files.push(join(ROOT, "src", "lib", "toolContent.ts"));

let failures = 0;
for (const path of files) {
  const text = readFileSync(path, "utf8");
  for (const pattern of BANNED) {
    if (pattern.test(text)) {
      const match = text.match(pattern)?.[0] ?? pattern.source;
      console.error(`FAIL ${path.replace(ROOT + "\\", "")}: ${match}`);
      failures++;
    }
  }
}

if (failures > 0) {
  console.error(`\nATS claim check failed: ${failures} forbidden phrase(s).`);
  process.exit(1);
}
console.log(`ATS claim check passed (${files.length} files scanned).`);
