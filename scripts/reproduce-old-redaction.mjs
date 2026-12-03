#!/usr/bin/env node
/**
 * Reproduce the pre-change PdfRedaction algorithm on a generated two-page PDF.
 *
 * The old component loaded the source twice: pdf.js found matching text items,
 * then pdf-lib drew black rectangles on top of those items in the original PDF
 * and saved it. This script uses the same algorithm so `pdftotext` can show
 * whether the underlying text was actually removed.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

// pdf.js 6 assumes Node 22's Promise.withResolvers; the local Node is 20.
if (!Promise.withResolvers) {
  Promise.withResolvers = () => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

const OUT_DIR = join(process.cwd(), "test-artifacts", "redaction-repro");
mkdirSync(OUT_DIR, { recursive: true });
const beforePath = join(OUT_DIR, "before.pdf");
const afterPath = join(OUT_DIR, "after.pdf");

const source = await PDFDocument.create();
const font = await source.embedFont(StandardFonts.Helvetica);
const lines = [
  ["Name: Ibrahim", "IBAN: SA0380000000608010167519", "Code: 12345"],
  ["Name: Fatima", "IBAN: SA0380000000608010167519", "Code: 98765"],
];
for (const pageLines of lines) {
  const page = source.addPage([595, 842]);
  page.drawText(pageLines[0], { x: 50, y: 700, size: 14, font });
  page.drawText(pageLines[1], { x: 50, y: 670, size: 14, font });
  page.drawText(pageLines[2], { x: 50, y: 640, size: 14, font });
}
const originalBytes = await source.save();
writeFileSync(beforePath, originalBytes);

// Exact old component logic: case-insensitive comma/newline terms, pdf.js
// geometry converted to pdf-lib coordinates, black rectangles drawn on the
// original page, then pdf.save().
const terms = ["name", "iban", "code"];
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  import.meta.url
).toString();
const doc = await pdfjs.getDocument({ data: new Uint8Array(originalBytes) }).promise;
const pdf = await PDFDocument.load(originalBytes);
let total = 0;
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const pdfPage = pdf.getPage(p - 1);
  for (const item of content.items) {
    const str = "str" in item ? item.str : "";
    if (!str) continue;
    const low = str.toLowerCase();
    if (!terms.find((term) => low.includes(term))) continue;
    const tr = item.transform;
    const w = item.width;
    const h = item.height || 10;
    pdfPage.drawRectangle({
      x: tr[4],
      y: viewport.height - tr[5] - h,
      width: w,
      height: h + 2,
      color: rgb(0, 0, 0),
    });
    total++;
  }
}
writeFileSync(afterPath, await pdf.save());

const pdftotext = (path) =>
  spawnSync("pdftotext", [path, "-"], { encoding: "utf8" }).stdout.replace(/\f/g, "");

console.log(`old algorithm drew ${total} black rectangles`);
console.log("--- pdftotext BEFORE ---");
console.log(pdftotext(beforePath).trim());
console.log("--- pdftotext AFTER (old code) ---");
console.log(JSON.stringify(pdftotext(afterPath).trim()));
