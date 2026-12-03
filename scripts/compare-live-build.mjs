#!/usr/bin/env node
/**
 * B3 evidence: compare the deployed HTML with a clean local build.
 *
 * Usage: node scripts/compare-live-build.mjs <path-to-clean-.next>
 * The script fetches the live home page, extracts the Next build id and every
 * /_next/static/ asset URL, then reports how many exist in the clean build.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const nextDir = process.argv[2];
if (!nextDir) {
  console.error("usage: node scripts/compare-live-build.mjs <path-to-clean-.next>");
  process.exit(2);
}

const html = await (await fetch("https://www.choosetools.com")).text();
const liveBuildId = html.match(/<!--([A-Za-z0-9_-]{20,})-->/)?.[1] ?? null;
const dpl = html.match(/[?&]dpl=(dpl_[A-Za-z0-9]+)/)?.[1] ?? null;
const assets = [...new Set(
  [...html.matchAll(/\/_next\/static\/[^"' )]+/g)].map((m) => m[0].split("?")[0]),
)];

let found = 0;
const missing = [];
for (const asset of assets) {
  const local = join(nextDir, asset.replace(/^\/_next\//, ""));
  if (existsSync(local)) found++;
  else missing.push(asset);
}

const localBuildId = readFileSync(join(nextDir, "BUILD_ID"), "utf8").trim();
console.log(`live build id:  ${liveBuildId}`);
console.log(`live deployment: ${dpl}`);
console.log(`clean build id: ${localBuildId}`);
console.log(`live static assets: ${assets.length}`);
console.log(`present in clean build: ${found}`);
console.log(`missing from clean build: ${missing.length}`);
if (missing.length) console.log(missing.slice(0, 10).join("\n"));
console.log(
  found === assets.length && liveBuildId === localBuildId
    ? "RESULT: live HTML matches the clean build exactly."
    : "RESULT: live HTML does NOT match this clean build.",
);
