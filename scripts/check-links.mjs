#!/usr/bin/env node
/**
 * Link check over the built site (.next/server/app).
 * Fast byte-scan pass; skips gracefully if no build output exists.
 */
import { readdirSync, statSync, existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP_DIR = join(ROOT, ".next", "server", "app");

if (!existsSync(APP_DIR)) {
  console.log("Link check skipped (no .next build output). Run `npm run build` first.");
  process.exit(0);
}

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(APP_DIR);
const routes = new Set(["/"]);
const htmlFiles = [];
for (const f of files) {
  const rel = relative(APP_DIR, f).split("\\").join("/");
  if (rel.endsWith(".html")) {
    if (rel.endsWith("_not-found.html")) continue;
    const route = "/" + rel.replace(/\.html$/, "");
    routes.add(route);
    if (route === "/en") routes.add("/");
    else if (route.startsWith("/en/")) routes.add(route.slice(3));
    htmlFiles.push({ file: f, route });
  }
  if (rel.endsWith("opengraph-image.png.body")) routes.add("/" + rel.replace(/\.body$/, ""));
}
for (const extra of ["/robots.txt", "/sitemap.xml", "/manifest.webmanifest", "/icon.png", "/apple-icon.png", "/favicon.ico"]) routes.add(extra);

const norm = (href) => {
  let p = href.split("#")[0].split("?")[0];
  if (!p.startsWith("/")) return null;
  if (p.length > 1 && p.endsWith("/")) p = p.replace(/\/+$/, "");
  return p || "/";
};

const NEEDLE = Buffer.from('href="');
const unresolved = [];
const seen = new Set();
let linkCount = 0;
let nextFile = 0;
async function worker() {
  while (nextFile < htmlFiles.length) {
    const { file, route } = htmlFiles[nextFile++];
    const buf = await readFile(file);
    let from = 0;
    while (true) {
      const at = buf.indexOf(NEEDLE, from);
      if (at < 0) break;
      const start = at + NEEDLE.length;
      const end = buf.indexOf(0x22, start);
      if (end < 0) break;
      from = end + 1;
      const raw = buf.toString("latin1", start, end);
      if (!raw.startsWith("/") || raw.startsWith("//")) continue;
      const p = norm(raw);
      if (!p) continue;
      if (p.startsWith("/_next/") || p.startsWith("/api/")) continue;
      linkCount++;
      if (!routes.has(p)) {
        const key = `${route} -> ${p}`;
        if (!seen.has(key)) { seen.add(key); unresolved.push({ from: route, to: p }); }
      }
    }
  }
}
await Promise.all(Array.from({ length: Math.min(16, Math.max(htmlFiles.length, 1)) }, worker));

let sitemapBad = [];
const sitemapPath = join(APP_DIR, "sitemap.xml.body");
if (existsSync(sitemapPath)) {
  const xml = (await readFile(sitemapPath, "utf8"));
  const re = /<loc>([^<]+)<\/loc>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    try {
      const u = new URL(m[1]);
      const p = norm(u.pathname);
      if (p && !routes.has(p)) sitemapBad.push(p);
    } catch { sitemapBad.push(m[1]); }
  }
}

console.log(`Link check: ${htmlFiles.length} pages, ${linkCount} internal links, ${sitemapBad.length === 0 ? "ok" : sitemapBad.length + " sitemap issues"}.`);
if (unresolved.length > 0) {
  console.error(`\nUnresolved internal links (${unresolved.length}):`);
  for (const u of unresolved.slice(0, 100)) console.error(`  ${u.from} -> ${u.to}`);
  process.exit(1);
}
if (sitemapBad.length > 0) {
  console.error(`\nSitemap entries with no route (${sitemapBad.length}):`);
  for (const p of [...new Set(sitemapBad)].slice(0, 100)) console.error(`  ${p}`);
  process.exit(1);
}
console.log("Link check passed: every internal link and sitemap entry resolves to a built route.");
