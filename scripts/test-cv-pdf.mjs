#!/usr/bin/env node
/**
 * B2 verification: the CV export must contain REAL visible, selectable text.
 * pdftotext -layout must return English and Arabic strings whole and in the
 * order they were entered (logical order), not per-character or reversed.
 */
import { buildCvPdf, sortRuns } from "../src/lib/cvPdf.mjs";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TD = join(ROOT, "test-artifacts", "cv");
mkdirSync(TD, { recursive: true });

const canvas = createCanvas(100, 100);
const ctx = canvas.getContext("2d");
ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 100, 100);
const png = new Uint8Array(canvas.toBuffer("image/png"));
const fontBytes = readFileSync(join(ROOT, "public/fonts/Amiri-Regular.ttf"));

// x values are canvas pixels; right-aligned runs end at the content margin.
const runs = [
  { text: "محمد عبد الله الأحمد الغامدي", x: 1574, y: 120, size: 40, align: "right", direction: "rtl" },
  { text: "مهندس برمجيات", x: 1574, y: 170, size: 24, align: "right", direction: "rtl" },
  { text: "mohammed@example.com", x: 1574, y: 220, size: 18, align: "right", direction: "rtl" },
  { text: "+966 50 123 4567", x: 1574, y: 250, size: 18, align: "right", direction: "rtl" },
  { text: "Skills: JavaScript, TypeScript, React", x: 1574, y: 320, size: 18, align: "right", direction: "rtl" },
  { text: "خبرة", x: 1574, y: 360, size: 18, align: "right", direction: "rtl" },
  { text: "2020 - 2024", x: 1574, y: 400, size: 16, align: "right", direction: "rtl" },
];
const enRuns = [
  { text: "John Doe", x: 80, y: 120, size: 40, align: "left", direction: "ltr" },
  { text: "Software Engineer", x: 80, y: 170, size: 24, align: "left", direction: "ltr" },
  { text: "john@example.com", x: 80, y: 220, size: 18, align: "left", direction: "ltr" },
  { text: "+1 555 123 4567", x: 80, y: 250, size: 18, align: "left", direction: "ltr" },
  { text: "Skills: JavaScript, TypeScript, React", x: 80, y: 320, size: 18, align: "left", direction: "ltr" },
  { text: "2020 - 2024", x: 80, y: 400, size: 16, align: "left", direction: "ltr" },
];

let failures = 0;
const check = (ok, label, detail) => {
  if (ok) console.log("  ok   " + label);
  else { console.error(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`); failures++; }
};
const stripBidi = (s) => s.replace(/[\u200E\u200F\u202A-\u202E]/g, "");
const pdftotext = "C:\\Users\\sAssa\\AppData\\Local\\Microsoft\\WinGet\\Packages\\oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe\\poppler-25.07.0\\Library\\bin\\pdftotext.exe";
const pdfinfo = "C:/Users/sAssa/AppData/Local/Microsoft/WinGet/Packages/oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe/poppler-25.07.0/Library/bin/pdfinfo.exe";
const qpdf = "C:\\Program Files\\qpdf 12.4.2\\bin\\qpdf.exe";

function extract(pdfPath, txtPath) {
  execSync(`"${pdftotext}" -layout "${pdfPath}" "${txtPath}"`);
  return stripBidi(readFileSync(txtPath, "utf8"));
}

console.log("logical-order text extraction");
for (const [label, isRtl, r] of [["ar", true, runs], ["en", false, enRuns]]) {
  const bytes = await buildCvPdf({ pages: [{ png, runs: r }], pageSizePt: [595.28, 841.89], isRtl, fontBytes });
  const pdfPath = join(TD, `cv-${label}.pdf`);
  writeFileSync(pdfPath, bytes);
  console.log(`\n=== ${label} (${bytes.length} bytes) ===`);

  const info = execSync(`"${pdfinfo}" "${pdfPath}"`, { encoding: "utf8" });
  check(/595\.28 x 841\.89/.test(info), `${label}: A4 page size`);

  const text = extract(pdfPath, join(TD, `cv-${label}.txt`));
  console.log(text.slice(0, 300));

  for (const run of r) {
    check(text.includes(run.text), `${label}: extracted whole string "${run.text.slice(0, 32)}"`);
  }
  const positions = r.map((run) => text.indexOf(run.text));
  check(positions.every((p, i) => p >= 0 && (i === 0 || p > positions[i - 1])),
    `${label}: pdftotext order matches input order`, JSON.stringify(positions));
  check(!text.includes("?"), `${label}: no "?" substitution characters`);

  // Visible text: the old raster implementation wrapped the text layer in
  // `3 Tr` (invisible). The new export must NOT do that.
  const qdfPath = join(TD, `cv-${label}.qdf`);
  execSync(`"${qpdf}" --qdf "${pdfPath}" "${qdfPath}"`);
  const qdf = readFileSync(qdfPath, "utf8");
  check(!/3\s*Tr/.test(qdf), `${label}: text is visible (no 3 Tr invisible mode)`);
}

console.log("\nmulti-page export");
{
  const pageRuns = (label, y) => [{ text: `Page ${label} selectable text`, x: 80, y, size: 28, align: "left", direction: "ltr" }];
  const bytes = await buildCvPdf({
    pages: [{ png, runs: pageRuns("one", 120) }, { png, runs: pageRuns("two", 120) }],
    pageSizePt: [595.28, 841.89], isRtl: false, fontBytes,
  });
  const pdfPath = join(TD, "cv-multipage.pdf");
  writeFileSync(pdfPath, bytes);
  const info = execSync(`"${pdfinfo}" "${pdfPath}"`, { encoding: "utf8" });
  check(/Pages:\s+2/.test(info), "multi-page PDF has 2 pages");
  const text = extract(pdfPath, join(TD, "cv-multipage.txt"));
  check(text.includes("Page one selectable text") && text.includes("Page two selectable text"),
    "both pages contain selectable text");
}

console.log("\nsortRuns");
check(sortRuns([{ text: "b", y: 200 }, { text: "a", y: 100 }], false).map((r) => r.text).join("") === "ab",
  "runs sort top-to-bottom for reading order");

console.log("\nfallback");
{
  const bytes = await buildCvPdf({ pages: [{ png, runs: enRuns }], pageSizePt: [595.28, 841.89], isRtl: false });
  check(bytes.length > 900, "no-font fallback still produces a PDF");
}

if (failures > 0) { console.error(`\ncv-pdf tests failed: ${failures}`); process.exit(1); }
console.log("\ncv-pdf tests passed.");
console.log("artifacts:", TD);
