#!/usr/bin/env node
/**
 * A4 — keep donation/impact claims unproven and on one source.
 *
 * `src/lib/impact.json` is the canonical cause list and status. Home, donate
 * and the About page render from it. This guard makes sure no per-locale copy
 * reintroduces a number or a concrete outcome that has no cited source.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const read = (p) => readFileSync(join(ROOT, p), "utf8");

const impact = json("src/lib/impact.json");
const locales = readdirSync(join(ROOT, "messages"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""));

let failures = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const get = (obj, path) => path.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);

console.log("canonical source (src/lib/impact.json)");
check("impact is explicitly unverified", impact.verified === false);
check("defines the three causes in order",
  JSON.stringify(impact.causes.map((c) => c.key)) === JSON.stringify(["trees", "water", "orphans"]));
check("no cause publishes a number", impact.causes.every((c) => c.value === null));
for (const locale of locales) {
  check(`${locale}: status is present`, typeof impact.status[locale] === "string" && impact.status[locale].length > 0);
}

console.log("\nEnglish source carries no unproven figures");
const en = json("messages/en.json");
const enText = JSON.stringify(en);
const forbidden = [
  /one dollar plants one tree/i,
  /1 tree/i,
  /1 well/i,
  /one well/i,
  /dig a well/i,
  /plant trees/i,
  /planting trees/i,
  /care for orphans/i,
  /sponsor an orphan/i,
  /100%\s*directly/i,
  /1\$/,
];
for (const pattern of forbidden) {
  check(`no ${pattern} in messages/en.json`, !pattern.test(enText));
}

console.log("\nAll locales carry the softened copy");
for (const locale of locales) {
  const m = json(`messages/${locale}.json`);
  for (const cause of impact.causes) {
    check(`${locale}: ${cause.key} home copy`,
      typeof get(m, `home.${cause.homeLabelKey}`) === "string" &&
      typeof get(m, `home.${cause.homeDescKey}`) === "string");
    check(`${locale}: ${cause.key} donate title matches home`,
      get(m, `pages.donate.causes.${cause.key}.title`) === get(m, `home.${cause.homeLabelKey}`));
    check(`${locale}: ${cause.key} donate desc`,
      typeof get(m, `pages.donate.causes.${cause.key}.desc`) === "string" &&
      get(m, `pages.donate.causes.${cause.key}.desc`).length > 0);
  }
  check(`${locale}: no numeric impact placeholder`, !/"1\$"|"impact[123]n":\s*"[1-9]/.test(read(`messages/${locale}.json`)));
}

console.log("\nPages render from the canonical source");
const home = read("app/[locale]/page.tsx");
const donate = read("app/[locale]/donate/page.tsx");
const about = read("src/components/StaticPage.tsx");
check("home page imports impact.json", /@\/lib\/impact\.json/.test(home));
check("home page iterates impact.causes", /impact\.causes\.map/.test(home));
check("donate page imports impact.json", /@\/lib\/impact\.json/.test(donate));
check("donate page iterates impact.causes", /const causes = impact\.causes/.test(donate) && /causes\.map/.test(donate));
check("about page reads the canonical status", /impact\.status/.test(about));

if (failures > 0) {
  console.error(`\nimpact claim checks failed: ${failures} failure(s).`);
  process.exit(1);
}
console.log("\nimpact claim checks passed.");
