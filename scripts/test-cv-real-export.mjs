#!/usr/bin/env node
/**
 * Real-app CV export test: fills the actual /ar/text/cv-builder form in a real
 * browser, clicks Generate, captures the downloaded PDF, and asserts pdftotext +
 * pdf.js extraction for default/classic/modern/minimal.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "package.json"));
const WebSocket = require("next/dist/compiled/ws");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE = "http://localhost:3100/ar/text/cv-builder";
const PDFTOTEXT = "C:\\Users\\sAssa\\AppData\\Local\\Microsoft\\WinGet\\Packages\\oschwartz10612.Poppler_Microsoft.Winget.Source_8wekyb3d8bbwe\\poppler-25.07.0\\Library\\bin\\pdftotext.exe";
const ar = JSON.parse(readFileSync(join(ROOT, "messages/ar.json"), "utf8"));
const HEADINGS = [ar.cv.summary, ar.cv.experience, ar.cv.education, ar.cv.skills, ar.cv.languages];

const FORM = {
  name: "محمد عبد الله الأحمد الغامدي",
  title: "مهندس برمجيات",
  email: "mohammed@example.com",
  phone: "+966 50 123 4567",
  location: "الرياض، السعودية",
  summary: "خبرة في تطوير الويب وتصميم الأنظمة.",
  expTitle: "مطور واجهات",
  company: "شركة التقنية",
  expStart: "2020",
  expEnd: "2024",
  bullets: "تطوير تطبيقات ويب\nتحسين الأداء",
  degree: "بكالوريوس علوم حاسب",
  school: "جامعة الملك سعود",
  eduStart: "2016",
  eduEnd: "2020",
  skills: "JavaScript, TypeScript, React",
  language: "العربية",
  level: "لغة أم",
};

let failures = 0;
const check = (ok, label, detail) => {
  if (ok) console.log("  ok   " + label);
  else { console.error(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`); failures++; }
};
const stripBidi = (s) => s.replace(/[\u200E\u200F\u202A-\u202E]/g, "");

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Set();
    ws.on("message", (data) => {
      const msg = JSON.parse(String(data));
      if (msg.id) { const p = this.pending.get(msg.id); this.pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result); }
      else for (const fn of this.listeners) fn(msg);
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify(payload)); });
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  close() { try { this.ws.close(); } catch {} }
}

async function connectCdp(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/version`);
  const { webSocketDebuggerUrl } = await res.json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
  return new CDP(ws);
}

async function waitForPort(proc, timeoutMs = 15000) {
  let buf = "";
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Chrome debug port timeout\n" + buf)), timeoutMs);
    const onData = (d) => {
      buf += String(d);
      const m = buf.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
      if (m) { clearTimeout(timer); proc.stderr.off("data", onData); resolve(Number(m[1])); }
    };
    proc.stderr.on("data", onData);
    proc.on("exit", (code) => { clearTimeout(timer); reject(new Error("Chrome exited " + code + "\n" + buf)); });
  });
}

async function extractPdfJs(pdfPath) {
  if (!Promise.withResolvers) {
    Promise.withResolvers = function withResolvers() {
      let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
      return { promise, resolve, reject };
    };
  }
  const pdfJsPath = join(ROOT, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.mjs");
  const { getDocument } = await import(pathToFileURL(pdfJsPath).href);
  const data = new Uint8Array(readFileSync(pdfPath));
  const pdf = await getDocument({ data, useSystemFonts: true }).promise;
  const parts = [];
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent({ includeMarkedContent: true });
      const stack = [];
      const byY = new Map();
      for (const item of content.items) {
        if (item.type === "beginMarkedContent" || item.type === "beginMarkedContentProps") { stack.push(item.tag); continue; }
        if (item.type === "endMarkedContent") { stack.pop(); continue; }
        if (typeof item.str !== "string" || stack.includes("Artifact")) continue;
        const y = Math.round(item.transform[5]);
        if (!byY.has(y)) byY.set(y, []);
        byY.get(y).push({ x: item.transform[4], str: item.str });
      }
      parts.push([...byY.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => items.sort((a, b) => a.x - b.x).map((i) => i.str).join("")).join("\n"));
    }
  } finally { await pdf.cleanup(); }
  return stripBidi(parts.join("\n"));
}

function extractPdftotext(pdfPath) {
  return stripBidi(spawnSync(PDFTOTEXT, ["-layout", pdfPath, "-"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).stdout || "");
}

async function waitForServer(url, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(2000) }); if (r.ok) return; } catch {}
    await sleep(300);
  }
  throw new Error("Server not ready: " + url);
}

// Reuse a running dev/prod server when present. Otherwise start the built app
// so `npm test` can exercise the real form without a manually managed server.
async function ensureServer() {
  try {
    const r = await fetch(BASE, { signal: AbortSignal.timeout(2000) });
    if (r.ok) return { server: null };
  } catch {}
  if (!existsSync(join(ROOT, ".next"))) {
    console.log("No .next build found, skipping real-app export test. Run `npm run build` first.");
    return { skip: true };
  }
  const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextBin, "start", "-p", "3100"], {
    cwd: ROOT,
    stdio: "ignore",
  });
  try {
    await waitForServer(BASE, 60000);
  } catch (e) {
    try { server.kill(); } catch {}
    throw e;
  }
  return { server };
}

async function exportTemplate(cdp, sessionId, template, downloadDir) {
  await cdp.send("Page.navigate", { url: BASE }, sessionId);
  await cdp.send("Page.loadEventFired", {}, sessionId).catch(() => {});
  // wait for hydration
  for (let i = 0; i < 60; i++) {
    const r = await cdp.send("Runtime.evaluate", { expression: "document.readyState", returnByValue: true }, sessionId);
    if (r.result.value === "complete") break;
    await sleep(250);
  }
  await sleep(1500);

  const fillScript = async (form, tpl) => {
    const set = (el, val) => {
      if (!el) throw new Error("missing element for " + val);
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const byPh = (ph, nth = 0) => [...document.querySelectorAll("input,textarea")].filter(e => e.placeholder === ph)[nth];
    set(byPh("الاسم الكامل"), form.name);
    set(byPh("المسمى الوظيفي", 0), form.title);
    set(byPh("البريد الإلكتروني"), form.email);
    set(byPh("الهاتف"), form.phone);
    set(byPh("المدينة/الدولة", 0), form.location);
    set(byPh("جملتان إلى ثلاث عن خبرتك وأهدافك المهنية"), form.summary);
    set(byPh("المسمى الوظيفي", 1), form.expTitle);
    set(byPh("جهة العمل"), form.company);
    set(byPh("من", 0), form.expStart);
    set(byPh("إلى", 0), form.expEnd);
    set(byPh("الإنجازات (سطر لكل نقطة)"), form.bullets);
    set(byPh("الدرجة العلمية"), form.degree);
    set(byPh("الجهة التعليمية"), form.school);
    set(byPh("من", 1), form.eduStart);
    set(byPh("إلى", 1), form.eduEnd);
    set(byPh("افصل بينها بفواصل: Excel, إدارة المشاريع, SQL"), form.skills);
    const addLang = [...document.querySelectorAll("button")].find(b => b.textContent.includes("إضافة لغة"));
    if (addLang) addLang.click();
    await new Promise(r => setTimeout(r, 100));
    set(byPh("اللغة"), form.language);
    set(byPh("المستوى"), form.level);
    const tplLabel = { classic: "كلاسيكي", modern: "عصري", minimal: "بسيط" }[tpl];
    if (tplLabel) {
      const btn = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === tplLabel);
      if (btn) btn.click();
    }
    return "ok";
  };

  const fillRes = await cdp.send("Runtime.evaluate", {
    expression: `(${fillScript})(${JSON.stringify(FORM)}, ${JSON.stringify(template)})`,
    returnByValue: true,
    awaitPromise: true,
  }, sessionId);
  if (fillRes.result.value !== "ok") throw new Error("fill failed: " + JSON.stringify(fillRes));

  const before = new Set(readdirSync(downloadDir));
  await cdp.send("Runtime.evaluate", {
    expression: `[...document.querySelectorAll("button")].find(b=>b.textContent.includes("إنشاء السيرة الذاتية")).click()`,
    returnByValue: true,
  }, sessionId);

  // Wait for result card, then click download.
  for (let i = 0; i < 120; i++) {
    const r = await cdp.send("Runtime.evaluate", {
      expression: `!![...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="تنزيل")`,
      returnByValue: true,
    }, sessionId);
    if (r.result.value) break;
    await sleep(250);
  }
  await cdp.send("Runtime.evaluate", {
    expression: `[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="تنزيل").click()`,
    returnByValue: true,
  }, sessionId);

  for (let i = 0; i < 120; i++) {
    const files = readdirSync(downloadDir).filter(f => f.endsWith(".pdf") && !f.endsWith(".crdownload") && !before.has(f));
    if (files.length > 0) {
      const p = join(downloadDir, files[0]);
      // wait for size to stabilize
      let last = -1;
      for (let j = 0; j < 20; j++) {
        const size = statSync(p).size;
        if (size > 0 && size === last) return p;
        last = size; await sleep(100);
      }
      return p;
    }
    await sleep(250);
  }
  throw new Error("No downloaded PDF for " + template + " in " + downloadDir);
}

function assertPdf(label, pdfPath) {
  const text = extractPdftotext(pdfPath);
  for (const h of HEADINGS) check(text.includes(h), `${label}: pdftotext has "${h}"`, JSON.stringify(text.slice(0, 300)));
  check(/mohammed@example\.com/.test(text), `${label}: pdftotext has email`);
  check(/\+966\s*50\s*123\s*4567/.test(text), `${label}: pdftotext has phone`);
  check(/الرياض\s*،?\s*السعودية/.test(text), `${label}: pdftotext has city`);
  check(!/ةيدوعسلا\s*،\s*ضايرلا/.test(text), `${label}: pdftotext has no reversed city`);
  check(!text.includes("الخ\u0015برات العملية") && !text.includes("الخXبرات العملية"), `${label}: no corrupted experience heading`);
  return text;
}

async function assertPdfJs(label, pdfPath) {
  const text = await extractPdfJs(pdfPath);
  for (const h of HEADINGS) check(text.includes(h), `${label}: pdf.js has "${h}"`, JSON.stringify(text.slice(0, 300)));
  check(text.includes("mohammed@example.com"), `${label}: pdf.js has email`);
  check(text.replace(/\s+/g, " ").includes("+966 50 123 4567") || text.includes("+966501234567"), `${label}: pdf.js has phone`);
  check(/الرياض\s*،?\s*السعودية/.test(text), `${label}: pdf.js has city`);
  check(!text.includes("ةيدوعسلا ،ضايرلا") && !text.includes("ةيدوعسلا،ضايرلا"), `${label}: pdf.js has no reversed city`);
  check(!text.includes("\u0015") && !/الخXبرات/.test(text), `${label}: pdf.js has no corrupted heading chars`);
}

async function main() {
  if (!statSync(CHROME, { throwIfNoEntry: false })) {
    console.log("Chrome not found, skipping real-app export test.");
    return;
  }
  const serverInfo = await ensureServer();
  if (serverInfo.skip) return;
  const userData = mkdtempSync(join(tmpdir(), "cv-chrome-"));
  const downloadDir = mkdtempSync(join(tmpdir(), "cv-dl-"));
  const proc = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-port=0", `--user-data-dir=${userData}`,
    "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let cdp;
  try {
    const port = await waitForPort(proc);
    cdp = await connectCdp(port);
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloadDir, eventsEnabled: true });

    for (const template of ["default", "classic", "modern", "minimal"]) {
      console.log(`\nreal export ${template}`);
      // clear download dir for template
      for (const f of readdirSync(downloadDir)) try { rmSync(join(downloadDir, f), { force: true }); } catch {}
      const pdfPath = await exportTemplate(cdp, sessionId, template, downloadDir);
      const dest = join(ROOT, "test-artifacts", "cv", `real-${template}.pdf`);
      writeFileSync(dest, readFileSync(pdfPath));
      assertPdf(template, dest);
      await assertPdfJs(template, dest);
    }
  } finally {
    try { cdp?.close(); } catch {}
    try { proc.kill(); } catch {}
    try { serverInfo.server?.kill(); } catch {}
    await sleep(500);
    try { rmSync(userData, { recursive: true, force: true }); } catch {}
    try { rmSync(downloadDir, { recursive: true, force: true }); } catch {}
  }
}

await main();
if (failures > 0) { console.error(`\nreal-export tests failed: ${failures}`); process.exit(1); }
console.log("\nreal-export tests passed.");
