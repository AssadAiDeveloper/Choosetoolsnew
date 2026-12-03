#!/usr/bin/env node
/**
 * B2 verification: the CV export must contain REAL visible, selectable text.
 * Every available extractor (pdftotext, pdf.js, pdfminer.six, mutool) must
 * return English and Arabic strings whole and in the order they were entered
 * (logical order), not per-character or reversed.
 *
 * pdf.js exposes marked-content boundaries via getTextContent({
 * includeMarkedContent: true }). The shaped visible runs are marked
 * `/Artifact`, so this harness skips them and reads only the invisible
 * logical-order layer.
 */
import { buildCvPdf, sortRuns } from "../src/lib/cvPdf.mjs";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createCanvas } from "@napi-rs/canvas";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TD = join(ROOT, "test-artifacts", "cv");
mkdirSync(TD, { recursive: true });

const canvas = createCanvas(100, 100);
const ctx = canvas.getContext("2d");
ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 100, 100);
const png = new Uint8Array(canvas.toBuffer("image/png"));
const fontBytes = readFileSync(join(ROOT, "public/fonts/Amiri-Regular.ttf"));

const AR_NAME = "محمد عبد الله الأحمد الغامدي";
const REVERSED_AR_NAME = [...AR_NAME].reverse().join("");
const EN_NAME = "John Doe";
const AR_CITY = "الرياض، السعودية";
const REVERSED_AR_CITY = [...AR_CITY].reverse().join("");
const arMessages = JSON.parse(readFileSync(join(ROOT, "messages", "ar.json"), "utf8"));
const HEADINGS = [
  arMessages.cv.summary,
  arMessages.cv.experience,
  arMessages.cv.education,
  arMessages.cv.skills,
  arMessages.cv.languages,
];

// x values are canvas pixels; right-aligned runs end at the content margin.
const runs = [
  { text: AR_NAME, x: 1574, y: 120, size: 40, align: "right", direction: "rtl" },
  { text: "مهندس برمجيات", x: 1574, y: 170, size: 24, align: "right", direction: "rtl" },
  { text: "mohammed@example.com", x: 80, y: 220, size: 18, align: "left", direction: "ltr" },
  { text: "   •   ", x: 290, y: 220, size: 18, align: "left", direction: "ltr" },
  { text: "+966 50 123 4567", x: 360, y: 220, size: 18, align: "left", direction: "ltr" },
  { text: "   •   ", x: 520, y: 220, size: 18, align: "left", direction: "ltr" },
  { text: AR_CITY, x: 590, y: 220, size: 18, align: "left", direction: "rtl" },
  { text: "Skills: JavaScript, TypeScript, React", x: 1574, y: 320, size: 18, align: "right", direction: "rtl" },
  { text: "خبرة", x: 1574, y: 360, size: 18, align: "right", direction: "rtl" },
  { text: "2020 - 2024", x: 1574, y: 400, size: 16, align: "right", direction: "rtl" },
];
const enRuns = [
  { text: EN_NAME, x: 80, y: 120, size: 40, align: "left", direction: "ltr" },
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

// pdf.js 6.x uses Promise.withResolvers, which Node 20 does not expose yet.
if (!Promise.withResolvers) {
  Promise.withResolvers = function withResolvers() {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  };
}

let getPdfJsDocument = null;
async function loadPdfJs() {
  if (!getPdfJsDocument) {
    const pdfJsPath = join(ROOT, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.mjs");
    const mod = await import(pathToFileURL(pdfJsPath).href);
    getPdfJsDocument = mod.getDocument;
  }
  return getPdfJsDocument;
}

async function extractPdfJs(pdfPath) {
  const getDocument = await loadPdfJs();
  const data = new Uint8Array(readFileSync(pdfPath));
  const pdf = await getDocument({ data, useSystemFonts: true }).promise;
  const parts = [];
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent({ includeMarkedContent: true });
      const markedContent = [];
      const byBaseline = new Map();
      for (const item of content.items) {
        if (item.type === "beginMarkedContent" || item.type === "beginMarkedContentProps") {
          markedContent.push(item.tag);
          continue;
        }
        if (item.type === "endMarkedContent") {
          markedContent.pop();
          continue;
        }
        // The visible shaped runs are artifacts; only the invisible logical
        // order layer should reach the assertions.
        if (typeof item.str !== "string" || markedContent.includes("Artifact")) continue;
        const y = Math.round(item.transform[5]);
        if (!byBaseline.has(y)) byBaseline.set(y, []);
        byBaseline.get(y).push({ x: item.transform[4], str: item.str });
      }
      const ordered = [...byBaseline.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([, items]) => items.sort((a, b) => a.x - b.x).map((item) => item.str).join(""));
      parts.push(ordered.join("\n"));
      parts.push("\n");
    }
  } finally {
    await pdf.cleanup();
  }
  return parts.join("");
}

function findCommand(name) {
  const finder = process.platform === "win32" ? "where" : "which";
  try {
    const lines = execSync(`${finder} ${name}`, {
      encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    return lines[0] || null;
  } catch {
    return null;
  }
}

function findPythonWithPdfMiner() {
  const probe = join(TD, "_pdfminer-probe.py");
  writeFileSync(probe, "import pdfminer\n");
  for (const cmd of ["python", "py -3", "python3"]) {
    try { execSync(`${cmd} "${probe}"`, { stdio: "ignore" }); return cmd; } catch { /* try next */ }
  }
  return null;
}

const pythonCmd = findPythonWithPdfMiner();
const mutoolCmd = findCommand("mutool");
const pdfMinerScript = join(TD, "_extract-pdfminer.py");
if (pythonCmd) {
  writeFileSync(pdfMinerScript,
    "import sys\nfrom pdfminer.high_level import extract_text\nsys.stdout.write(extract_text(sys.argv[1]))\n");
}

function extractPdfMiner(pdfPath) {
  return execSync(`${pythonCmd} "${pdfMinerScript}" "${pdfPath}"`, {
    encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  });
}

function extractMutool(pdfPath) {
  return execSync(`"${mutoolCmd}" draw -F txt -o - "${pdfPath}"`, {
    encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  });
}

console.log(`extractors: pdftotext, pdf.js, pdfminer.six ${pythonCmd ? "(available)" : "(unavailable)"}, mutool ${mutoolCmd ? "(available)" : "(unavailable)"}`);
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

  const expectedName = label === "ar" ? AR_NAME : EN_NAME;
  const lines = text.split(/\r?\n|\f/).map((line) => line.trim()).filter(Boolean);
  check(lines[0] === expectedName, `${label}: pdftotext first line equals input name`,
    JSON.stringify(lines[0]));

  for (const run of r) {
    const ok = text.includes(run.text) ||
      (label === "ar" && run.text === AR_CITY && /الرياض\s*،?\s*السعودية/.test(text));
    check(ok, `${label}: extracted whole string "${run.text.slice(0, 32)}"`);
  }
  let cursor = 0;
  const positions = r.map((run) => {
    let p = text.indexOf(run.text, cursor);
    if (p < 0 && label === "ar" && run.text === AR_CITY) {
      const rest = text.slice(cursor);
      const m = rest.match(/الرياض\s*،?\s*السعودية/);
      p = m ? cursor + m.index : -1;
    }
    if (p >= 0) cursor = p + (run.text === AR_CITY ? "الرياض، السعودية".length : run.text.length);
    return p;
  });
  check(positions.every((p, i) => p >= 0 && (i === 0 || p > positions[i - 1])),
    `${label}: pdftotext order matches input order`, JSON.stringify(positions));
  check(!text.includes("?"), `${label}: no "?" substitution characters`);

  const extractors = [
    ["pdftotext", () => extract(pdfPath, join(TD, `cv-${label}.txt`))],
    ["pdf.js", () => extractPdfJs(pdfPath)],
  ];
  if (pythonCmd) extractors.push(["pdfminer.six", () => extractPdfMiner(pdfPath)]);
  if (mutoolCmd) extractors.push(["mutool", () => extractMutool(pdfPath)]);

  const reversedReports = [];
  for (const [name, extractor] of extractors) {
    const extracted = stripBidi(await extractor());
    const extractedLines = extracted.split(/\r?\n|\f/).map((line) => line.trim()).filter(Boolean);
    check(extractedLines[0] === expectedName,
      `${label}: ${name} extracts name in logical order`, JSON.stringify(extractedLines[0]));
    const occurrences = extracted.split(expectedName).length - 1;
    check(occurrences === 1, `${label}: ${name} name appears exactly once`, String(occurrences));

    if (label === "ar") {
      const cityOk = extracted.includes(AR_CITY) || /الرياض\s*،?\s*السعودية/.test(extracted);
      check(cityOk,
        `${label}: ${name} extracts contact city in logical order`, JSON.stringify(extracted.slice(0, 140)));
      const reversedCount = extracted.split(REVERSED_AR_NAME).length - 1;
      if (reversedCount > 0) {
        reversedReports.push(`${name}: name:${reversedCount}`);
        console.log(`  REPORT ${label}: reversed Arabic name appears in ${name}: ${reversedCount} time(s)`);
      } else {
        console.log(`  ok   ${label}: ${name} reversed Arabic name absent`);
      }
      const reversedCityCount = extracted.split(REVERSED_AR_CITY).length - 1;
      if (reversedCityCount > 0) {
        reversedReports.push(`${name}: city:${reversedCityCount}`);
        console.log(`  REPORT ${label}: reversed Arabic city appears in ${name}: ${reversedCityCount} time(s)`);
      } else {
        console.log(`  ok   ${label}: ${name} reversed Arabic city absent`);
      }
    }
  }
  if (label === "ar") {
    console.log(`  reversed-form report: ${reversedReports.length ? reversedReports.join(", ") : "none"}`);
  }

  // The invisible layer supplies extraction; the visible, shaped run must be
  // restored to normal rendering and marked as an artifact.
  const qdfPath = join(TD, `cv-${label}.qdf`);
  execSync(`"${qpdf}" --qdf "${pdfPath}" "${qdfPath}"`);
  const qdf = readFileSync(qdfPath, "utf8");
  const hiddenLayers = (qdf.match(/3\s+Tr/g) || []).length;
  const visibleModes = (qdf.match(/0\s+Tr/g) || []).length;
  const artifactRuns = (qdf.match(/\/Artifact\s+BMC/g) || []).length;
  check(hiddenLayers === r.length, `${label}: one invisible logical layer per run`,
    `${hiddenLayers}/${r.length}`);
  check(visibleModes === r.length, `${label}: visible text rendering mode restored`,
    `${visibleModes}/${r.length}`);
  check(artifactRuns === r.length, `${label}: visible runs marked as artifacts`,
    `${artifactRuns}/${r.length}`);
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

console.log("\nArabic section headings");
{
  const headingRuns = HEADINGS.map((text, i) => ({
    text, x: 1574, y: 120 + i * 70, size: 34, align: "right", direction: "rtl",
  }));
  const bytes = await buildCvPdf({
    pages: [{ png, runs: headingRuns }], pageSizePt: [595.28, 841.89], isRtl: true, fontBytes,
  });
  const pdfPath = join(TD, "cv-headings.pdf");
  writeFileSync(pdfPath, bytes);

  const text = stripBidi(extract(pdfPath, join(TD, "cv-headings.txt")));
  const lines = text.split(/\r?\n|\f/).map((line) => line.trim()).filter(Boolean);
  check(JSON.stringify(lines) === JSON.stringify(HEADINGS),
    "pdftotext extracts all five headings exactly", JSON.stringify(lines));
  check(!text.includes("الخ\u0015برات العملية") && !text.includes("الخXبرات العملية"),
    "experience heading has no ligature escape or stray X");

  const pdfJsText = stripBidi(await extractPdfJs(pdfPath));
  const pdfJsLines = pdfJsText.split(/\r?\n|\f/).map((line) => line.trim()).filter(Boolean);
  check(JSON.stringify(pdfJsLines) === JSON.stringify(HEADINGS),
    "pdf.js extracts all five headings exactly", JSON.stringify(pdfJsLines));
  check(!pdfJsText.includes("\u0015") && !pdfJsText.includes("X"),
    "all extracted headings are free of control characters and stray X");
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
