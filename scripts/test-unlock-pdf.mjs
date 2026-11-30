#!/usr/bin/env node
/**
 * Tests for the "Unlock PDF" tool.
 *
 * The Node tests cover the deterministic parts: /Encrypt detection, refusing to
 * re-save an encrypted file, and real qpdf fixtures for the two cases from the
 * audit (AES-256 with a user password, AES-128 with an owner password only).
 * The browser-only raster path is represented by a source guard plus direct
 * pdf.js password checks against those fixtures — pdf.js is the same decryptor
 * unlockPdf() uses before it paints the canvas.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { hasEncryptDictionary, stripPdfPassword } from "../src/lib/pdfEncrypt.mjs";

let failures = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const ascii = (s) => new TextEncoder().encode(s);

async function makePdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText("Unlock fixture", { x: 72, y: 760, size: 18, font });
  return doc.save();
}

function findQpdf() {
  const candidates = [
    process.env.QPDF_PATH,
    "qpdf",
    "C:\\Program Files\\qpdf 12.4.2\\bin\\qpdf.exe",
  ].filter(Boolean);
  for (const candidate of candidates) {
    const r = spawnSync(candidate, ["--version"], { encoding: "utf8" });
    if (r.status === 0) return candidate;
  }
  return null;
}

console.log("hasEncryptDictionary");
check("plain bytes are not encrypted", hasEncryptDictionary(ascii("hello world")) === false);
check("empty input is not encrypted", hasEncryptDictionary(new Uint8Array(0)) === false);
check("/Encrypt token is detected", hasEncryptDictionary(ascii("trailer <</Encrypt 4 0 R>>")) === true);

const plain = await makePdf();
check("pdf-lib output has no /Encrypt", hasEncryptDictionary(plain) === false);

console.log("\nstripPdfPassword — unencrypted input");
{
  const r = await stripPdfPassword(plain);
  check("returns ok", r.ok === true, JSON.stringify(r));
  if (r.ok) {
    check("output has no /Encrypt", hasEncryptDictionary(r.bytes) === false);
    const reload = await PDFDocument.load(r.bytes);
    check("output is a readable PDF", reload.getPageCount() === 1);
  }
}

console.log("\nstripPdfPassword — encrypted input (regression: must not return a file)");
{
  // Append an /Encrypt reference to a valid PDF: enough for the detector and
  // for the guard even on machines without qpdf.
  const encrypted = new Uint8Array([...plain, ...ascii("\ntrailer <</Encrypt 4 0 R>>")]);
  const r = await stripPdfPassword(encrypted);
  check("returns failure", r.ok === false, JSON.stringify(r));
  check("reason is 'encrypted'", r.ok === false && r.reason === "encrypted", JSON.stringify(r));
}

console.log("\nstripPdfPassword — invalid input");
{
  const r = await stripPdfPassword(ascii("this is not a pdf"));
  check("returns failure", r.ok === false, JSON.stringify(r));
  check("reason is 'error'", r.ok === false && r.reason === "error", JSON.stringify(r));
}

console.log("\nUnlockPdf UI guard");
{
  const src = readFileSync(new URL("../src/components/tools/UnlockPdf.tsx", import.meta.url), "utf8");
  check("prompts for a password", /stage\s*===\s*"password"/.test(src));
  check("passes the typed password to unlockPdf", /unlockPdf\(bytes,\s*\w+\)/.test(src));
  check("shows a wrong-password error", /wrongPassword/.test(src));
}

const qpdf = findQpdf();
if (!qpdf) {
  console.log("\nSKIPPED qpdf fixtures: qpdf not found. Set QPDF_PATH to enable them.");
} else {
  const dir = mkdtempSync(join(tmpdir(), "ct-unlock-pdf-"));
  const plainPath = join(dir, "plain.pdf");
  const userPath = join(dir, "aes256-user.pdf");
  const ownerPath = join(dir, "aes128-owner.pdf");
  writeFileSync(plainPath, plain);

  const run = (args) => spawnSync(qpdf, args, { encoding: "utf8" });
  const userRun = run(["--encrypt", "user", "owner", "256", "--", plainPath, userPath]);
  // The flag form is needed to pass an empty user password on qpdf 12.
  const ownerRun = run([
    "--encrypt", "--user-password=", "--owner-password=owner", "--bits=128",
    "--use-aes=y", "--", plainPath, ownerPath,
  ]);
  check("qpdf created AES-256 user-password fixture", userRun.status === 0, userRun.stderr);
  check("qpdf created AES-128 owner-only fixture", ownerRun.status === 0, ownerRun.stderr);

  if (userRun.status === 0 && ownerRun.status === 0) {
    const enc = (args) => {
      const r = run(args);
      return `${r.stdout || ""}\n${r.stderr || ""}`;
    };
    check("AES-256 fixture uses AESv3", /AESv3/.test(enc(["--show-encryption", "--password=user", userPath])));
    check("AES-128 fixture uses AESv2", /AESv2/.test(enc(["--show-encryption", ownerPath])));
    check("AES-128 fixture opens with an empty user password", /Supplied password is user password/.test(enc(["--show-encryption", ownerPath])));

    const aes256 = new Uint8Array(readFileSync(userPath));
    const aes128 = new Uint8Array(readFileSync(ownerPath));
    check("AES-256 fixture has /Encrypt", hasEncryptDictionary(aes256) === true);
    check("AES-128 fixture has /Encrypt", hasEncryptDictionary(aes128) === true);
    check("stripPdfPassword refuses AES-256", (await stripPdfPassword(aes256)).ok === false);
    check("stripPdfPassword refuses AES-128 owner-only", (await stripPdfPassword(aes128)).ok === false);

    // pdf.js is the decryptor used by unlockPdf() before the canvas render.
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
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const root = dirname(dirname(fileURLToPath(import.meta.url)));
    pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
      join(root, "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
    ).toString();
    const load = async (bytes, password) => {
      const task = pdfjs.getDocument({
        data: bytes.slice(),
        ...(password ? { password } : {}),
      });
      try {
        const doc = await task.promise;
        return { ok: true, pages: doc.numPages };
      } catch (err) {
        return { ok: false, name: err?.name, code: err?.code };
      } finally {
        void task.destroy().catch(() => {});
      }
    };

    console.log("\nReal qpdf fixtures through pdf.js (the browser decrypt path)");
    const noPassword = await load(aes256);
    check("AES-256 asks for a password", noPassword.ok === false && noPassword.name === "PasswordException" && noPassword.code === 1, JSON.stringify(noPassword));
    const wrong = await load(aes256, "wrong");
    check("AES-256 rejects a wrong password", wrong.ok === false && wrong.name === "PasswordException" && wrong.code === 2, JSON.stringify(wrong));
    const correct = await load(aes256, "user");
    check("AES-256 opens with the correct password", correct.ok === true && correct.pages === 1, JSON.stringify(correct));
    const ownerOnly = await load(aes128);
    check("AES-128 owner-only opens without a user password", ownerOnly.ok === true && ownerOnly.pages === 1, JSON.stringify(ownerOnly));

    // The old bug returned a file that still had /Encrypt. The only success path
    // left is stripPdfPassword on plain input, whose output is checked again.
    const unlocked = await stripPdfPassword(plain);
    assert.equal(unlocked.ok, true);
    const unlockedPath = join(dir, "unlocked.pdf");
    writeFileSync(unlockedPath, unlocked.bytes);
    check("unlocked output is not encrypted per qpdf", !/Encrypted/.test(enc(["--show-encryption", unlockedPath])));
  }
}

if (failures > 0) {
  console.error(`\nunlock-pdf tests failed: ${failures} failure(s).`);
  process.exit(1);
}
console.log("\nunlock-pdf tests passed.");
