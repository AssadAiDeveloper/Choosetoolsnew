#!/usr/bin/env node
/**
 * Redaction guard: boxes must follow pdf.js text coordinates, and the exported
 * PDF must contain page images instead of text operators (otherwise a black
 * rectangle only hides the word visually — the data is still in the file).
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument } from "pdf-lib";
import { findRedactionRects, buildRedactedPdf } from "../src/lib/redaction.mjs";

let failures = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`  ok   ${name}`);
  } catch (err) {
    console.error(`  FAIL ${name}: ${err.message}`);
    failures++;
  }
};

// 1. Geometry: page 792 pt tall, rendered at scale 2. A text item whose
// baseline is at y=700 pt with height 12 pt must be covered in canvas pixels.
const items = [
  { str: "Name: Ibrahim", transform: [12, 0, 0, 12, 50, 700], width: 90, height: 12 },
  { str: "IBAN SA03", transform: [12, 0, 0, 12, 50, 680], width: 70, height: 12 },
  { str: "other", transform: [12, 0, 0, 12, 50, 660], width: 30, height: 12 },
];
const viewport = { height: 792 * 2 };
const rects = findRedactionRects(items, viewport, 2, ["ibrahim", "iban"]);
await check("finds only matching text items", () => assert.equal(rects.length, 2));
await check("rectangle x follows transform and scale", () => assert.equal(rects[0].x, 100));
await check("rectangle y is measured from the top of the page", () => assert.equal(rects[0].y, (792 - 700) * 2 - 12 * 2 - 1));
await check("rectangle width follows item width and scale", () => assert.equal(rects[0].w, 180));
await check("rectangle covers the full glyph height", () => assert.equal(rects[0].h, 26));
await check("terms are matched case-insensitively", () => assert.equal(rects[1].term, "iban"));

// 2. A rasterised PDF has no text layer. Render a page with visible text,
// embed it with the same helper the component uses, and check with pdftotext.
const canvas = createCanvas(595, 842);
const ctx = canvas.getContext("2d");
ctx.fillStyle = "white";
ctx.fillRect(0, 0, 595, 842);
ctx.fillStyle = "black";
ctx.font = "24px Arial";
ctx.fillText("SECRET NAME 123", 40, 80);
const jpegBytes = canvas.toBuffer("image/jpeg", 90);

const bytes = await buildRedactedPdf([{ jpegBytes, widthPt: 595, heightPt: 842 }]);
await check("output is a one-page A4 PDF", async () => {
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  assert.equal(Math.round(doc.getPage(0).getWidth()), 595);
  assert.equal(Math.round(doc.getPage(0).getHeight()), 842);
});

// 3. Names must not use the "editing" false friend, and every locale needs
// the warning that redacted pages are exported as images.
const LOCALES = ["ar", "de", "en", "es", "fr", "hi", "id", "nl", "pt", "ru", "tr"];
const FALSE_FRIENDS = {
  es: /redacción/i, pt: /redação/i, fr: /rédaction/i, id: /redaksi/i,
  nl: /bewerking/i, ru: /редактирован/i, hi: /संपादन/,
};
await check("tool names avoid editing false friends", () => {
  for (const locale of LOCALES) {
    const data = JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"));
    const name = data.tools["pdf-redaction"].name;
    assert.ok(!FALSE_FRIENDS[locale]?.test(name), `${locale}: ${name}`);
  }
});
await check("all locales warn that pages become images", () => {
  for (const locale of LOCALES) {
    const data = JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8"));
    assert.ok(data.tool.redactionRasterNote?.trim(), `${locale}: missing warning`);
  }
});

const dir = mkdtempSync(join(tmpdir(), "choosetools-redaction-"));
const pdfPath = join(dir, "redacted.pdf");
writeFileSync(pdfPath, bytes);
const pdftotext = spawnSync("pdftotext", [pdfPath, "-"], { encoding: "utf8" });
if (pdftotext.error || pdftotext.status !== 0) {
  console.log("  skip pdftotext check (poppler not available)");
} else {
  await check("no extractable text remains in the output", () => {
    assert.equal(pdftotext.stdout.trim(), "");
  });
}

if (failures) {
  console.error(`\nredaction checks failed: ${failures}`);
  process.exit(1);
}
console.log("\nredaction checks passed.");
