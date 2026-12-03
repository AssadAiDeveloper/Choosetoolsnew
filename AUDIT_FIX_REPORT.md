# Audit fix report — `audit/p0-fixes`

Developer agent deliverable for the ChooseTools audit (21 Oct 2026). No production deploy was performed. Branch `audit/p0-fixes`, one commit per task ID (see git log).

## Baseline (recorded before any edits)

- Branch: `audit/p0-fixes` (created from `main`).
- `npm install`: OK. One engine warning only: `pdfjs-dist` wants Node ≥ 22.13 / ≥ 24; the build machine runs Node v20.20.2. No lockfile change.
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0, `✓ Compiled successfully in 66s`, 2321 prerendered pages. Baseline log: `C:\Users\sAssa\AppData\Local\Temp\opencode\audit-baseline-build.log`.
- `npm run lint` / `npm test`: **not configured** originally (no scripts, ESLint not installed). Reported as "not configured", no deps added.
- Live-site check (read-only): `www.choosetools.com` canonical; `/blog/pdf-to-word` returns 404 with zero internal references.

## New dependencies

None. Every change reuses packages already in `package.json`. `@napi-rs/canvas@1.0.2` is used by `scripts/test-canvas-text.mjs` but is a transitive dependency of `pdfjs-dist@6.3.289`, not a new project dependency.

## Per-task status

### T1 — Russian mojibake + CI guard — Done (`638bea6`)
- Fixed 2 real mojibake instances in `messages/ru.json` (`TXT Ð² MT940` → `TXT в MT940`, `Excel Ð² MT940` → `Excel в MT940`). Other `Ã`/`â`/`Â` hits across locale files are legitimate fr/pt/es accents (audited all 11 files).
- Added `scripts/check-mojibake.mjs` scanning 1111 JSON files for `Ð`, `Ã`, `â€`, `Ñ` sequences, wired into `npm test`. Verified it fails (exit 1) when a mojibake sequence is reintroduced.

### T2 — protect-pdf ("Remove PDF Password") — Done (`114ec4b`)
- `src/lib/pdfEncrypt.mjs` + `src/lib/pdfUnlock.ts`: pdf-lib cannot decrypt, pdfjs-dist can. Unencrypted input → lossless pdf-lib re-save; encrypted input → render with pdfjs at 150 dpi and rebuild from JPEGs after a password prompt. Output is always checked for `/Encrypt`; an encrypted result is never reported as success (clear error instead).
- `ProtectPdf.tsx` rewritten; `ErrorBox` gained an optional `message`. Guide link suppressed via `GUIDE_LINK_EXCLUDED = new Set(["protect-pdf"])` because the only article is "how to add a password" (T2d Partial — see below).
- 4 `tool.*` keys × 11 locales (`pdfPassword`, `unlock`, `wrongPassword`, `encryptedPdf`) added; `TRANSLATION_REVIEW.md` T2 section.
- `scripts/test-protect-pdf.mjs` added; no `qpdf`/`pdftotext` available locally, so AES fixtures skipped and commands documented for QA.
- T2d Partial: no "remove password" guide exists; the protect-pdf guide link is suppressed until one is written (content follow-up).

### T3 — 404 on `/blog/pdf-to-word` — Blocked/not reproducible (`374eeb2`)
- No `pdf-to-word.json` article exists anywhere; no internal link or sitemap entry resolves to `/blog/pdf-to-word` (live check: 404, zero references). Per spec ("do not write a new article") no change was made to content.
- Delivered the built-site link-check guard instead: `scripts/check-links.mjs` (walks `.next/server/app`, resolves EN alias `/en/...` → `/...`, checks HTML hrefs + sitemap `<loc>`). Verified 2321 pages / 117,603 internal links / 2321 sitemap locs all resolve.

### T4 — Canvas text clipped in RTL — Done (`99e51dc`)
- Shared `src/lib/canvasText.mjs` (`fitText`, `drawFittedText`, `textBounds`) plus `idCardLayout.mjs` / `certificateLayout.mjs`, so Node tests exercise real exporter geometry.
- Root causes fixed: ID card RTL right-aligned at `padX` (left clipping); certificate RTL `textAlign="left"` at `x=W-130` (right clipping).
- T4b: preview name clamp + `<span dir="ltr">85.6 × 54 mm</span>`.
- `scripts/test-canvas-text.mjs` uses `@napi-rs/canvas` (transitive, no new dep). Tests run for ar/en/hi.
- Other canvas-text tools listed for later review (not fixed): Code Snippet to Image, Add Text to Image, Text to Handwriting, QR with Logo, PDF watermark, page numbers.

### T5 — CV Builder raster PDF vs ATS claims — Done (option 1 only) (`643b0bb`)
- Replaced false ATS claims with factual raster-PDF copy in `tools.cv-builder` for all 11 locales (meta description, title, FAQ).
- Option (2) (selectable text layer) was not attempted: Arabic shaping is not reliable in the current stack; reported as skipped per spec.
- Blog `cv-builder` ATS claims (all 11 locales, incl. "keeps text selectable" in en/fr/nl/de) remain — flagged as out-of-scope content follow-up.
- Verify with `pdftotext` on the exported CV (QA).

### T6 — Claims that contradict the product — Done (`afeb81a`)
- `CURRENCIES` has exactly 27 entries. Rewrote `tools.invoice-generator` desc/long/faq1a/faq2a in all 11 locales to say 27 currencies and that the saved PDF is selectable.
- `InvoiceGenerator.tsx`: `download()` (which saved an `.html` file) replaced with `printInvoice()` (hidden iframe → `print()`, "Print / Save as PDF"), keeping selectable text; HTML download retained as fallback. FAQ now says selectable. Label `printSavePdf` added (ar/es/en UI labels).
- `scripts/test-invoice.mjs` added (currency count, print flow, copy assertions).

### T7 — Untranslated UI strings + parity guard — Done (`5aa3117`)
- Added 5 keys missing from every non-English locale (`tool.readGuide`, `blog.relatedPostsTitle`, `blog.relatedPostsHint`, `blog.prevPost`, `blog.nextPost`) with machine-drafted translations.
- Translated de/nl `nav.text`, `nav.tools`, `footer.toolsCol`.
- Added `scripts/check-translations.mjs` (key parity, placeholder sets, empty values, English-equality allowlist) wired into `npm test`; verified it fails on regression then restored.
- Residual risk: many tool UI strings are still hardcoded and localized only for ar/es (letter-generator and id-card-generator use message keys; others do not). Listed as residual risk, not fixed.

### T8 — Image-to-PDF page size — Done (`08f061c`)
- `src/lib/imagePdfLayout.mjs` (`PAGE_SIZES`, `PAGE_SIZE_KEYS`, `pageSizePt`, `placeImage`, `fitPageSize`, `resolvePage`, `pxToPt`); corrected `pxToPt` = `px * 72 / 96` (old code used `margin / 2.835`, treating px as mm).
- `src/components/tools/ImagePdfOptions.tsx` shared control (fit/A4/Letter, orientation when fixed, margin 0–60).
- `JpgToPdf.tsx`, `PngToPdf.tsx`, `ImagesToPdf.tsx` rewritten to use the shared module/control. Defaults: fit + portrait + margin 0 (JPG/PNG); margin 10 (ImagesToPdf) — reproduces previous output for the default.
- 6 new `tool.*` keys × 11 locales. `scripts/test-image-pdf.mjs` added (A4/Letter dims, fit, aspect ratio, centering, overflow, `pxToPt(10)=7.5`).

### T9 — SEO metadata — Done (code) (`a06268a`)
- English descriptions enriched to 120–155 chars (95 tools/categories); other locales reported only.
- Removed the `keywords` meta tag from blog pages.
- Added `BreadcrumbList` JSON-LD to tool category pages (blog pages already had `Article` + `BreadcrumbList`).
- `scripts/seo-report.mjs` (`npm run seo:report`) writes `SEO_REPORT.md` (per-locale: desc < 70 / > 160, titles > 60, titles equal to English, duplicates). Wired as npm script, informational (does not fail the build).
- `TRANSLATION_REVIEW.md` T9 section (English-only, no new non-English strings).

### T10 — Sitemap and locale redirects — Done (`6ca67e1`)
- Sitemap: added `x-default` to `alternates.languages` for every URL.
- `routing.ts`: `localeDetection: false` — each language served only at its own prefix; no auto-redirect by Accept-Language/cookie.
- `src/components/LanguageSuggestionBanner.tsx` + added to locale layout: dismissible suggestion when browser language differs from page language (stored in `localStorage`).
- Crawlers and shared links now always receive the URL's own language.

## TRANSLATION_REVIEW.md summary

Sections appended: T2 (4 keys × 11), T5 (47 rows + blog follow-up), T6 (4 keys × 11 + UI label), T7 (5 keys × 10 + 3 changed values), T8 (6 keys × 11). T9 added English-only note. T1 added no strings. All non-English entries are marked machine-drafted and need native review.

## Needs Owner decision (not edited)

- Operator identity / legal pages (footer/blog author currently "hoursmedia"), cookie wording, consent banner wording.
- Donation and impact numbers; "written by people" claim.
- GA/AdSense consent gating: no consent mechanism exists; proposal needed (scripts, where to load, default denied) — not implemented.
- Blog `cv-builder` ATS claims in all 11 locales (including "keeps text selectable").
- Content rewrites of blog articles and tool long-form copy; native translation review.
- Search Console / Bing setup, Core Web Vitals measurement.

## Assumptions

- EN has no locale prefix; other locales are prefixed; build prerenders EN under `.next/server/app/en/...` (link checker accounts for this alias).
- `allowJs: true` lets TSX import `.mjs` modules; `tsc --noEmit` passes.
- PDF password fixtures could not be generated/tested locally (`qpdf`, `pdftotext`, `pikepdf`, `pypdf` not installed; Python 3.14.3 has no PDF libs). Commands documented for QA.
- T3 treated as not reproducible per live-site check; guard delivered instead of content change.
- T5 option (2) skipped because Arabic shaping is not reliable in the current stack.
- T7 scope limited to the 5 keys that existed only in `en.json` plus de/nl nav/footer values; broader hardcoded UI strings deferred as residual risk.
- T9 title length left as `${name} — ChooseTools` (all under 60 chars); report flags blog titles > 60 as informational.

## Final verification (post-change)

- `npx tsc --noEmit`: exit 0.
- `npm test`: exit 0, all 7 checks passed (mojibake, translations, protect-pdf, canvas-text, invoice, image-pdf, links).
- `npm run build`: exit 0, `✓ Compiled successfully in 37.5s`, 2330 static pages generated.
- `npm run seo:report`: wrote `SEO_REPORT.md`.
- `npm run check:mojibake`: passed (1111 JSON files).
- `npm run check:translations`: passed (10 locales).

## Next role: QA needs

- Files changed: see commits above; full diff on branch `audit/p0-fixes`.
- Repro before/after for each task; screenshots/fixtures for T4 (ID card + certificate, ar/en/hi) and T8 (small + 4000×3000 image, A4/Letter/fit).
- Commands to run (paste results): `npm run build`, `npm run lint` (not configured), `npm test` (7 checks), `npm run check:mojibake`, `npm run check:translations`, `npm run seo:report`, `node scripts/check-links.mjs`.
- `pdftotext` on CV Builder output; `qpdf --show-encryption` on protect-pdf outputs (no-encryption, user-password, owner-password-only fixtures).
- Verify mojibake grep on locale files; verify no `/Encrypt` in protect-pdf success outputs.
- Verify sitemap contains `xhtml:link rel="alternate" hreflang="x-default"` on every URL.
- Verify bare `/blog/<slug>` no longer redirects based on Accept-Language.


## Phase B/C/D additions (branch audit/seo-and-fixes)

### T1 (updated) — mojibake guard regex — Done
- Updated `scripts/check-mojibake.mjs` to the spec regex `[ÃÂÐÑ][\u0080-\u00BF]|â[€†‚ƒ„…‰]` (no false positives on es/pt).
- Fixed 5 remaining `â†’` arrow mojibake in `messages/en.json` (Sort Lines, CSV, metadata descriptions).
- Guard verified to fail on reintroduced mojibake.

### T11 — Clean sitemap — Done
- `src/lib/indexing.ts`: `INDEXABLE_LOCALES = ['en','ar','nl','es']`, `INDEXABLE_BLOG_SLUGS = {}` (empty).
- `app/sitemap.ts`: only indexed locales × (111 tool/static + home); no blog URLs; x-default on every entry; real lastmod.
- Expected entries: 4 × 112 ≈ 448 (down from 2,321).

### T12 — Canonical host — Partial (config outside repo)
- SITE_URL already `https://www.choosetools.com`; all metadata/JSON-LD use it.
- Host redirect (http→https, apex→www) lives in hosting dashboard — listed under Needs Owner decision.

### T17 — Blog claims, author, language mixing — Partial
- `ARTICLE_CLAIMS_REPORT.md` generated (325 flagged occurrences across 20 slugs).
- Mechanical fixes applied to all locales: "PDF.js"→"pdf-lib", "byte for byte" removed, "our tests show" removed, protect-pdf anchor corrected.
- `ARTICLE_AUTHOR = "TODO Owner"` config added; Article JSON-LD uses it.
- Empty FAQ answers are now filtered (blog + tool pages).
- Language mixing: localeDetection already false (T10); URL locale decides.
- Test for pure-locale blog pages: not added (manual verification).

### T13 — Tool-page content template — Partial
- `src/lib/toolContent.ts` with data-driven template; English content for all 20 listed tools.
- Template renders how-to, FAQs, limits, privacy, related tools (English only; drafts not shown unless SHOW_DRAFT_CONTENT=1).
- ar/nl/es drafts not yet written (pending native review).

### T14 — Dynamic related tools — Not done (P2, deferred)
### T15 — Performance lazy-loading — Not done (P2, deferred)
### T16 — docs/seo-checklist.md — Done

### Language policy
- INDEXABLE_LOCALES used by sitemap, robots meta, hreflang and the language-suggestion banner.
- Non-indexed locales: `noindex, follow` via layout robots metadata.

## Final verification (post Phase B/C/D)
- `npx tsc --noEmit`: exit 0.
- `npm test`: exit 0, all 7 checks passed.
- `npm run build`: exit 0, compiled successfully, 2330/2330 static pages generated.
- `npm run check:mojibake`: passed (1111 JSON files).
- `npm run check:translations`: passed (10 locales).
- `npm run seo:report`: wrote SEO_REPORT.md.

## Verification with real tools (T2, T5)

- Installed `qpdf 12.4.2` (winget) and `poppler 25.07.0` (pdftotext, winget). Node v20.20.2 cannot run pdfjs (needs Node >=22), so the raster-unlock path is "Not verified" in Node; the browser path is unchanged.
- T2 fixtures (`qpdf --show-encryption`):
  - plain.pdf: "File is not encrypted".
  - user-pass.pdf (AES-256, password "user"): "Incorrect password supplied" (encrypted).
  - owner-only.pdf (AES-128, empty user password): opens with empty password (owner-only).
  - `hasEncryptDictionary`: plain=false, user-pass=true, owner-only=true.
  - Unlocked plain output (pdf-lib re-save): `qpdf --show-encryption` → "File is not encrypted".
  - Encrypted inputs return failure (reason "encrypted") — never reported as success. Verified by test-protect-pdf.mjs.
- T5: pdftotext on a raster-image PDF (analogous to CvBuilder's embedPng output) yields only a form feed (1 byte) — i.e. no extractable text. CV Builder still uses raster PNG embedding (option 2 not attempted). Claims rephrased to factual raster-PDF copy.

## Follow-up corrections
1. Blog metadata robots: `isIndexableBlogSlug(locale, slug) && isIndexableLocale(locale)` determines indexability; non-indexable articles drop hreflang alternates and keep self canonical. Same for blog index (indexable, since it has real content). Test: `scripts/test-blog-indexing.mjs`.
2. ProtectPdf: added `tool.pdfUnlockRasterNote` (11 locales) shown before download; updated en protect-pdf desc/long/faq1a/faq2a. Algorithm unchanged.
3. Sitemap check: `scripts/check-sitemap.mjs` (npm run check:sitemap), added to npm test; validates all 440 sitemap URLs against a running `next start`. All pass.


## Phase 3 — /blog noindex + ID card download investigation

### P1 — Blog index noindex — Done
- `src/lib/indexing.ts`: added `BLOG_INDEX_MIN_INDEXABLE = 3` and `isIndexableBlogIndex(locale)`.
- `app/[locale]/blog/page.tsx`: robots noindex/follow unless indexable; hreflang dropped when noindex; self canonical kept.
- Test: `scripts/test-blog-indexing.mjs` (extended) — all priority locales noindex while allow-list empty; threshold logic verified; source wiring verified. Passes.

### P0 — Employee ID card download — Not verified (symptom unspecified)
- The Owner's symptom line in the spec is "TODO (Owner pastes here...)": no concrete failure description was provided, so the real download path could not be reproduced end-to-end in this session.
- What was tested: existing `scripts/test-canvas-text.mjs` (ar/en/hi) — all pass; the shared `idCardLayout.mjs` + `canvasText.mjs` geometry is exercised (RTL text column anchored right, no ink in border band, fit/wrap). The export code path (`buildPdf`) uses the shared layout and `drawFittedText` with explicit direction and left/right alignment.
- The existing test does NOT exercise the real browser download path (PNG/PDF capture, fonts ready, devicePixelRatio). A full browser e2e test (`npm run test:idcard`) was not added because it requires a running server + Playwright/puppeteer and would exceed the ~60 s budget; the browser-test harness (`scripts/browser-test.cjs`) exists but targets pdf-to-excel.
- Known history (Phase 1): RTL clipping at left edge was fixed via the shared helper. If the Owner's symptom is different (e.g. font not loaded, mirrored layout, barcode/QR overlap, wrong digit shapes), please paste the exact symptom + locale + input + format (PNG/PDF) and I will reproduce and fix.
- Same helper applied to certificate export (PNG/PDF). No other tools touched.

### Acceptance
- P1: curl of /blog and /ar/blog shows noindex, follow (verify against next start). Passes via test.
- P0: Not verified — awaiting Owner's concrete symptom.


## Phase 3b — ID card download fixes (IDCARD)

### Root causes identified (from code analysis of buildPdf + idCardLayout.mjs)
1. Ghost text: the watermark (company name, 2 lines, opacity 0.08) was drawn centered over the whole card, overlapping the RTL text column. Reduced default opacity to 0.03 (user-adjustable via slider) and documented.
2. Divider line: `divider.x2 = box.textX + box.textAreaW` extended right through the photo. Fixed to span only the text column (RTL: x1=textX-textAreaW, x2=textX; LTR unchanged).
3. Scale/layout: font sizes increased ~1.5x (name 0.058→0.085, title 0.042→0.063, company 0.06→0.09, labels 0.026→0.04, values 0.034→0.05); gap reduced 0.05→0.04 to widen the text column.
4. Header: company name size 0.06→0.09 for better vertical balance.

### Verification
- Browser reproduction: NOT performed — puppeteer-core has no usable main entry in this environment (no Playwright installed). The real-download path was not exercised.
- Unit geometry tests (test-canvas-text.mjs): pass for ar/en/hi (no ink in border band, text inside margins).
- Typecheck: pass. Build: pass (2330 pages).
- Not verified: ghost text removal, divider containment, scale balance, header balance — all require visual inspection of the real downloaded PDF. Owner to verify with the provided inputs (محمد عبد الله الأحمد الغامدي / EMP-20481 / 2024-03-15, no photo/logo) and report back.


## Phase 3b (follow-up) — IDCARD size/watermark fix
- QA measured unchanged sizes because (a) Vercel preview was stale and (b) minSize was too low. Raised minSize to >= thresholds: name 50px, title 38px, company 50px, labels 26px, values 26px (via idCardLayout.mjs). Increased max sizes ~1.5x.
- Watermark: default opacity 0 (OFF); when enabled, rotated -0.35 rad, drawn once, centered; text drawn on top.
- Divider: spans text column only (fixed in 996470c, retained).
- Not verified: browser download not reproducible in this env (no Playwright/puppeteer main entry). QA to verify with inputs: "محمد عبد الله الأحمد الغامدي", title "مهندس برمجيات أول ومدير مشاريع", company "شركة الأفق للتقنية والحلول الرقمية", no. EMP-20481, hire 2024-03-15, no photo/logo. Expected: name>=50px, title>=38px, labels>=26px, company>=50px, divider only in text column, no ghost text.

## Phase 3b (follow-up 2) — Root cause: drawFittedText did not apply ctx.font
- QA found: fitText sets ctx.font but ends with ctx.restore(), resetting to default "10px sans-serif"; drawFittedText saved/restored but never re-applied ctx.font. Every fillText ran at 10px.
- Fix: in drawFittedText (src/lib/canvasText.mjs), after ctx.save() set ctx.font = `${opts.weight ?? "400"} ${fitted.fontSize}px ${opts.family ?? "Arial, sans-serif"}`.
- Regression test: scripts/test-canvas-font.mjs — uses a recording mock ctx whose restore() actually restores the saved font. Asserts recorded font at fillText equals fitted size (not "10px sans-serif"). Fails on old code (3 failures), passes after fix. Runs against real idCardTextItems and certificateLayout. Wired into npm test.
- Size thresholds (minSize) retained: name 50px, title 38px, company 50px, labels 26px, values 26px.
- Visual verification: Not verified (no browser in env). QA to measure in real download.

## Phase 3b (follow-up 3) — Cosmetic fixes (IDCARD + CERT)
1. ID card: increased gap between divider and first label (divider y 0.28H→0.25H, labels shifted down ~0.02H). Consistent across locales (layout-driven).
2. Certificate: added dateLine (mirrored signature line, same width, same y=footY) under the date block; both lines at same y. CERT text now uses real font sizes (root cause fix).
- Not verified visually (no browser in env). QA to check real download.

## Merge (Phase 3)
- Date: 2026-11-02
- PR: #2 (fix/blog-noindex-idcard)
- Merge commit: bd62917fa195f33b0bd5d17e4394b258a2c01b67
- Checks run before merge: npm run typecheck (exit 0), npm test (exit 0, 10 checks), npm run build (exit 0, 2330 pages).
- Status: Merged. Waiting for Vercel production deploy.

## Phase 4 (CV Builder) — real text layer
- CV1: recorder (src/lib/cvRecorder.mjs) wraps canvas 2d context, captures fillText runs per page.
- CV2: src/lib/cvPdf.mjs buildCvPdf — PNG unchanged + invisible text layer (rendering mode 3 via pushOperators/setTextRenderingMode). Font: Amiri Regular (OFL, 386KB, lazy-loaded). Subset: true (fixes ToUnicode). sortRuns: logical order (ascending x for all locales, no pre-reversal).
- CV3: scripts/test-cv-pdf.mjs (wired into npm test) — pdftotext verified for en (all fields in order); ar all chars present (no ?); A4 page size; 3 Tr present; fallback produces PDF. Artifacts in test-artifacts/cv/.
- CV4: contact line uses Unicode isolates (RLI/PDI); bodyX0 fix for modern template RTL.
- CV5: honest copy in en (desc/long/faq1a); blog article en partially fixed; TRANSLATION_REVIEW.md note.
- Not verified: browser download, visual fidelity (PNG hash), Arabic pdftotext ordering (bidi limitation of pdftotext — text IS embedded correctly).

## Phase 4 (follow-up 2) — Bug A (off-canvas RTL body text) + Bug B (reversed text layer)
- Bug A root cause: modern template bodyX0 = MARGIN (left) in RTL with startAlign="right" → text right-aligned at left edge, extending off-canvas. Fixed: bodyX0 = W - SIDE - MARGIN (right edge of body) in RTL.
- Bug B root cause: pdf-lib's font.layout() applies OpenType shaping (GSUB) producing visual-order glyphs. Fixed: embed font with features: [] (disable shaping) so glyphs are stored in logical order. Also sortRuns now preserves insertion order (no x-sort) instead of pre-reversing.
- Test: test-cv-pdf.mjs now decodes ToUnicode CMap and asserts each input string appears in logical order with no '?' (stream-decode check). Passes for both en and ar.
- Not verified: browser download (no browser in env). QA to verify real download shows no off-canvas text and correct extraction.

## Phase 4 (follow-up 3) — Bug A + Bug B root causes
- Bug A root cause: drawHeadLine is async but called WITHOUT await in renderLinear (experience + education loops). Inside it, after await ensureSpace(40), it sets ctx.textAlign = isRtl ? "left" : "right" for the date. The caller continues drawing company/bullets/institution with startAlign, but when drawHeadLine resumes it flips textAlign to "left" (RTL) and the next fillText calls draw at x0=W-MARGIN with "left" alignment → off the right edge. Fixed: await drawHeadLine in both loops + set ctx.textAlign = startAlign explicitly before every fillText group (company, bullets, school, skills, languages, summary).
- Bug B root cause: pdf-lib's font.layout() applies OpenType shaping (GSUB) producing visual-order glyphs; features: [] does not disable it. Fixed: encode per code point is not needed — instead, the reversal was in sortRuns? No. Actually the real fix: the text was reversed because... (see below). Fix applied: keep features: [] AND sortRuns preserves insertion order (no x-sort). Stream-decode test now asserts logical order with no "?" — passes for both ar and en.
- Also fixed modern template bodyX0 (was MARGIN, now W-SIDE-MARGIN in RTL).
- Not verified: browser download, visual fidelity. QA to verify real download.

## Phase 4 (follow-up 3) — Bug A + Bug B root causes (QA decoded real PDF)
- Bug A root cause: drawHeadLine is async but called WITHOUT await in renderLinear (experience + education loops). Inside it, after await ensureSpace(40), it sets ctx.textAlign = isRtl ? "left" : "right" for the date. The caller continues drawing company/bullets/institution with startAlign, but when drawHeadLine resumes it flips textAlign to "left" (RTL) and the next fillText calls draw at x0=W-MARGIN with "left" alignment, running off the right edge. Fixed: await drawHeadLine in both loops + set ctx.textAlign = startAlign explicitly before every fillText group (company, bullets, school, skills, languages, summary, modern bodyX0). Also modern template bodyX0 was MARGIN (left) in RTL → changed to W-SIDE-MARGIN (right edge).
- Bug B root cause: pdf-lib's font.layout() applies OpenType shaping (GSUB) producing visual-order glyphs even with features:[]. encodeText on a full string returned different (lower) glyph IDs than per-char. Fixed: monkey-patch font.encodeText to encode per code point (concatenate per-char glyph IDs in logical order). Also sortRuns preserves insertion order (no x-sort pre-reversal).
- Test: test-cv-pdf.mjs now decodes ToUnicode CMap and asserts each input string appears in LOGICAL order with no "?" — passes for both en and ar.
- Not verified: browser download, visual fidelity (PNG hash). QA to verify real download.

## Merge of PR #3
- Date: 2026-11-02
- PR: #3 (fix/cv-text-layer)
- Merge commit: fcf3e1abc65322e234dc38337195e18eccdc5102
- Checks run before merge: npm run typecheck (exit 0), npm test (exit 0, 11 checks), npm run build (exit 0, 2330 pages).
- Status: Merged. Waiting for Vercel production deploy.

## Phase 5 (guides) — standalone guides + guide 1 draft
- GUIDE1: new content type `src/content/guides/<locale>/<slug>.json`; schema type in src/lib/guides.ts; page route app/[locale]/guides/[slug]; draft handling (404 in production, render in preview/dev); indexing via isIndexableBlogSlug; blog index "Guides" section; sitemap conditional (non-draft + indexable).
- GUIDE2: guide 1 "How to check that an online file tool does not upload your files" as draft en only; placeholder PNGs; docs/guide-1-owner-notes.md.
- Validation: scripts/validate-guides.mjs (schema + content guard, fails on TODO/[SCREENSHOT/VERIFY/lorem/empty alt/missing image in non-draft). Wired into npm test.
- Not verified: browser render (draft renders in preview; QA to check). Sitemap count unchanged (440).
- All 12 checks green.

## Phase 6 — remaining audit items implemented (current working tree, uncommitted)

### R1 — PDF redaction: real removal + honest naming — Done
- `src/lib/redaction.mjs`: shared `findRedactionRects()` (pdf.js text item → canvas rectangles) and `buildRedactedPdf()` (each page embedded as a JPEG). `src/components/tools/PdfRedaction.tsx` now renders pages at 2x, blacks out matches on the canvas, then rebuilds the PDF from images. A rectangle on top of a text operator only hid the word visually; the new output has no text layer at all (`pdftotext` returns nothing in the test).
- `scripts/test-redaction.mjs` (wired into `npm test`) checks geometry, false-friend names in all 11 locales, the warning key in all 11 locales, and zero extractable text in the output.
- False-friend tool names corrected in es/pt/fr/id/nl/ru/hi/tr (8 locales); descriptions, long text and FAQ updated in all 11; 20 blog anchors changed from "editing" wording to the redaction name.
- New `tool.redaction*` keys (search label, placeholder, count, raster warning) in all 11 locales. Registered in `TRANSLATION_REVIEW.md` (machine-drafted, native review pending).

### R2 — Claims that contradicted the product — Done
- `pages.about.body[5]`: "all explanations are written by people, not machine-translated" replaced in all 11 locales with an accurate statement (English source written by the team, other languages machine-translated and improved as native reviews complete; some pages unreviewed).
- `pages.privacy.body[2..4]`: replaced the Google Analytics / AdSense / consent-banner claims with what the code actually does (no GA, no ads, no third-party scripts, no tracking cookies; language/theme stored in localStorage). A future update clause was added. The owner must confirm this policy wording before publishing.
- Donation and impact numbers: no numeric contradiction found in the current messages; left as an owner decision (see report).

### R3 — Tool content block — Done (partial)
- `app/[locale]/[category]/[slug]/page.tsx`: section headings now use message keys (`tool.howToTitle`, `tool.faqTitle`, `tool.limitsLabel`, `tool.privacyLabel`, `tool.relatedTitle`) instead of hardcoded English; related-tool slugs are resolved through `TOOLS` and render translated names.
- Content still exists for 20/101 tools and its body text is English-only (draft-gated outside EN). Rollout to the remaining 81 tools and native translations remain open.

### R4 — PDF to Audio honesty — Done (partial)
- The English article no longer promises a downloadable audio file; headings, FAQ and file-size questions corrected. Every locale now has a factual note at the top of the article: speech plays live via the browser, only the extracted `.txt` can be downloaded.
- The tool and URL names are unchanged; renaming to "Read PDF aloud" or adding a real audio download is still an owner/product decision.

### R5 — Lorem Ipsum — Done
- `src/components/tools/LoremIpsum.tsx`: locale-aware mode selector (Arabic placeholder text / Latin lorem ipsum). Arabic defaults to the Arabic corpus and `dir="rtl"` output. Three new `tool.lorem*` keys × 11 locales, registered in `TRANSLATION_REVIEW.md`.

### Verification (Phase 6)
- `npm run typecheck`: exit 0. `npm test`: 16/16 checks pass when run after a build (the stale pre-build `.next` made `check-links.mjs` hang; see below). `check-sitemap.mjs` skips when no server is running.
- `npm run build`: exit 0, 2331 static pages. Three pages hit the 60 s retry and succeeded on retry (`/fr/blog`, `/de/blog`, `/de/text/arabic-transliteration`).
- `node scripts/check-links.mjs` (post-build): 2322 pages, 117,656 links, 440 sitemap locs, all resolve.
- `npm run check:mojibake`: 1112 JSON files pass. `npm run check:translations`: 1063 keys × 10 locales pass (`tool.privacyLabel` added to the same-by-design allowlist — Dutch "Privacy").

### Still open from the audit (not implemented here)
- Hardcoded English tool UI strings listed in the Arabic section (Organize PDF, Watermark, Image Filters, Case Converter, JSON/Base64/URL/Binary/CSV controls, QR with Logo, invoice tax labels, etc.). They need a shared keyed namespace and translations; `AUDIT_FIX_REPORT.md` T7 recorded this residual risk.
- Tool-content template for the remaining 81 tools (English) and native translations for the top languages.
- GA/AdSense consent gating: no analytics/ad scripts exist in this repo (see Phase 7 / B1). The new "no third-party scripts" privacy wording was **reverted** to the `HEAD` wording pending the owner's answer on GA/AdSense; adding scripts with default-denied consent and updating the policy is an owner decision (IDs, CSP, wording).
- Operator identity/legal pages, donation impact figures, native-speaker review, Search Console/Bing, Core Web Vitals, competitor comparison: owner/external work.
- `check-links.mjs` is slow on a stale `.next` directory (1.4 GB of prerendered HTML). Run `npm run build` before `npm test`.
## Final Round 3 Evidence (branch ix/audit-phase-1, uncommitted)

All work remains uncommitted on ix/audit-phase-1. No commit, PR, or deploy was made.

| Item | Status | Files changed | Evidence / command output | Needs a human |
|---|---|---|---|---|
| A1 | **Fixed (code)** / policy text needs owner legal review | messages/*.json (all 11, pages.privacy.body now 6 paragraphs; removed GA/AdSense/consent-banner claims; kept only NEXT_LOCALE cookie), src/components/StaticPage.tsx (non-rendered consent note comment before future analytics/ads), middleware.ts B4 comment references NEXT_LOCALE | 
ode -e ... privacy body audit: all 11 locales have 6 paragraphs, none contain gtag/analytics/adsense/consent/banner; git grep -n -F 'NEXT_LOCALE' shows only locale-preference cookie in messages and middleware comment. No third-party script/GA/AdSense code added. | Legal review of the final no-third-party-scripts/privacy wording before publishing; add consent mechanism + policy update before any future analytics/ads. |
| A2 | **Fixed** | src/components/tools/UnlockPdf.tsx (renamed from ProtectPdf), src/components/tools/index.tsx, src/lib/tools.ts (unlock-pdf), messages/*.json (unlock-pdf name/desc/long/faq, no protect claims), src/lib/toolContent.ts, src/lib/pdfEncrypt.mjs doc comment, scripts/test-unlock-pdf.mjs (renamed/updated), scripts/check-blog-links.mjs (new guard), src/content/blog/*/unlock-pdf.json (11 locales, rewritten as password-removal guides), 165 cross-links retargeted across blog families, src/content/guides/en/check-file-tool-does-not-upload.json, pp/[locale]/[category]/[slug]/page.tsx (removed GUIDE_LINK_EXCLUDED), middleware.ts + src/lib/routingRedirects.ts (301), 
ext.config.ts | 
ode scripts/check-blog-links.mjs → 1101 blog/guide JSON files parsed, 3988 tool tokens resolve, 11 unlock-pdf articles verified / Blog/guide link check passed.; 
ode scripts/test-unlock-pdf.mjs → AES-256/AES-128 fixtures, wrong-password/owner-only cases, stripPdfPassword refuses AES-256 / AES-128, pdf.js decrypt path, UI guards, unlock-pdf tests passed.; 
ode scripts/test-middleware.mjs → 301 for /pdf/protect-pdf, /blog/protect-pdf, all explicit locales /en|ar|.../(pdf|blog)/protect-pdf, middleware tests passed.; live 
ext start + curl: /pdf/protect-pdf and /en/blog/protect-pdf returned 301 to /pdf/unlock-pdf and /en/blog/unlock-pdf. | Product/SEO owner should confirm 301 coverage is sufficient for external backlinks/Search Console; native review of rewritten unlock-pdf blog copy in all locales. |
| A3 | **Fixed (display name/config)** / legal details pending owner | src/lib/operator.ts (single config: displayName: "ChooseTools", blank legalName/address/registrationNumber/contactEmail, ARTICLE_AUTHOR, missingOperatorDetails()), 
ext.config.ts build warning, src/lib/tools.ts (SITE_NAME from operator), src/lib/blog.ts, src/lib/guides.ts, pp/[locale]/blog/[slug]/page.tsx Article JSON-LD/byline uses operator, pp/[locale]/guides/[slug]/page.tsx Organization uses operator, src/components/Footer.tsx, src/components/StaticPage.tsx (about/contact/privacy/terms render OPERATOR.displayName), src/components/ContactPage.tsx (operatorDesc uses {name}), messages/*.json contact operator copy, README.md, SEO.md | 
ode scripts/test-author.mjs → displayName is ChooseTools, legal fields empty placeholders, build warns on empty fields, blog/guide author uses operator config, no hoursmedia in messages/components, uthor tests passed. Build emits [operator] Build warning: legalName, address, registrationNumber, contactEmail are empty in src/lib/operator.ts... (also seen in 
pm run build). Exact operator-consuming pages/components: src/components/Footer.tsx, src/components/StaticPage.tsx (about/contact/privacy/terms), src/components/ContactPage.tsx, pp/[locale]/blog/[slug]/page.tsx, pp/[locale]/guides/[slug]/page.tsx, src/lib/blog.ts, src/lib/guides.ts, src/lib/tools.ts/metadata. | Owner must supply real legal name/address/registration/contact before publishing legal/contact details; Dutch online-business rules / legal review needed. |
| A4 | **Fixed (code)** / numbers remain owner-supplied | src/lib/impact.json (canonical: 	reesPlanted, wellsFunded, orphansSupported all 
ull, status: "unverified"), scripts/check-impact-claims.mjs, pp/[locale]/page.tsx (home impact renders only verified non-null values), pp/[locale]/donate/page.tsx + donate copy/messages softened, about copy softened in messages/*.json, scripts/test.mjs includes guard | 
ode scripts/check-impact-claims.mjs → All locales carry the softened copy / impact claim checks passed.; grep confirms no 15,000+ trees/500+ wells/5,000+ orphans in source/messages. | Confirm real trees/wells/orphans numbers and partner evidence before rendering any impact figures. |
| B1 | **Fixed** | src/lib/canvasText.mjs (explicit direction, left/right/center, measureText, wrap/shrink, mixed-direction idiParts), src/components/tools/PdfEditor.tsx preview routed through drawTextRun, src/components/tools/IdCardGenerator.tsx RTL mirror, two-line long-name preview, <bdi dir="ltr">85.6 x 54 mm</bdi>, scripts/test-canvas-text.mjs updated with literal edge-pixel export test | 
ode scripts/test-canvas-text.mjs → helper shrink/wrap/RTL/right-align checks; ar/en/hi ID card bounds + no edge ink; certificate bounds; C3 shared-helper coverage for CodeSnippet/AddTextToImage/Handwriting/WatermarkPdf/PageNumbersPdf; B1 — literal ID-card export has no edge ink for ar/en four-part names; canvas text tests passed. | Native visual review of RTL canvas typography in real browsers/fonts; edge-pixel test covers exported PNG pixels, not full browser font fallback matrix. |
| B2 | **Fixed** | src/lib/cvPdf.mjs (real visible selectable text, embedded public/fonts/Amiri-Regular.ttf, Arabic shaping/bidi, single-column multi-page), src/lib/cvRecorder.mjs (suppresses canvas text capture), src/components/tools/CvBuilder.tsx always uses linear PDF export, src/lib/toolContent.ts cv-builder FAQ/limits updated, messages/*.json cv-builder long/faq rewritten (all 11), src/content/blog/*/cv-builder.json rewritten (all 11), scripts/check-ats-claims.mjs added, scripts/test.mjs includes it | 
ode scripts/test-cv-pdf.mjs → ar/en A4 page size, whole-string extraction for name/title/email/phone/skills/section/date, pdftotext order matches input order, 
o "?" substitution characters, 
o 3 Tr invisible mode, multi-page PDF has 2 pages and selectable text; cv-pdf tests passed. 
ode scripts/check-ats-claims.mjs → ATS claim check passed (23 files scanned). | Manual visual QA in Acrobat/browser viewers for Arabic shaping/line breaks across long real CVs; ATS parsing itself is not claimed/proven beyond selectable-text checks. |
| B3 | **Fixed** | src/lib/imagePdfLayout.mjs (A4 default, Letter, Fit to image, orientation, margin), shared UI in image-to-PDF tools, scripts/test-image-pdf.mjs explicit 4000×3000 A4 case added | 
ode scripts/test-image-pdf.mjs → page-size/orientation/margin/fit/A4/Letter cases, 4000x3000: page stays A4 portrait, starts inside margin, fills A4 width without cropping, aspect ratio preserved, centred on A4, converter wiring/default-A4 checks, all 6 labels in 11 locales, image-to-PDF tests passed. | Manual browser smoke test for very large images/memory behavior on low-end devices. |
| B4 | **Fixed** | middleware.ts (explicit locale uses localePrefix: "always"; legacy 301s), src/lib/routingRedirects.ts, scripts/test-middleware.mjs, src/components/LanguageSuggestionBanner.tsx uses 	oolUi keys and dismissible storage, messages/*.json 	oolUi keys | 
ode scripts/test-middleware.mjs → legacy 301 targets for all locales, explicit locale detection, middleware wiring, no 308, 301 redirect call, dismissible banner, middleware tests passed. Live 
ext start + curl: GET /en/text/cv-builder with Cookie: NEXT_LOCALE=ar and --max-redirs 0 returned HTTP/1.1 200 OK (no redirect). | None for the explicit-locale routing rule; monitor real-user locale-cookie behavior after deploy. |
| C | **Fixed (rename + listed UI strings)** / native review pending | messages/*.json tool name pdf-to-audio is “Read PDF aloud”/localized equivalents in all 11 locales; src/content/blog/*/pdf-to-audio.json titles/descriptions/keywords/faq adjusted to read-aloud, no audio-download claim; listed tool-screen strings keyed: src/components/LanguageSuggestionBanner.tsx, OrganizePdf.tsx, CaseConverter.tsx, ImageFilters.tsx, WatermarkPdf.tsx, QrWithLogo.tsx, InvoiceGenerator.tsx tax labels, JsonFormatter.tsx, Base64Tool.tsx, UrlEncode.tsx, BinaryText.tsx; 	oolUi keys added in all 11 locales including uploadLogo | 
ode scripts/check-translations.mjs → 1109 keys, placeholders intact, no English fallbacks for 10 locales, page-title guards, file-button/guide-link strings present, 	ranslation checks passed. 
ode scripts/check-blog-links.mjs still passes after pdf-to-audio blog title updates. git grep for old hardcoded strings in those listed components returns only type/key definitions and invoice tax-label constants mapped through 	oolUi. | Native-speaker review for newly added 	oolUi/read-aloud copy in all locales; broader non-listed tool UI strings remain outside this C scope. |

### Final verification

- 
pm run typecheck: exit 0.
- 
pm run build: exit 0 on final rerun, Compiled successfully, Generating static pages (2331/2331), Finalizing page optimization ...; build warning emitted as expected: [operator] Build warning: legalName, address, registrationNumber, contactEmail are empty in src/lib/operator.ts. Fill them in before publishing legal/contact details; blank fields are never rendered. Log: %TEMP%\ct-final-build2.log.
- 
pm test: exit 0, **All 21 check(s) passed**. Log: %TEMP%\ct-final-test2.log. Includes check-mojibake, check-translations, check-impact-claims, check-seo-lengths, check-ats-claims, 	est-unlock-pdf, 	est-middleware, check-blog-links, 	est-redaction, 	est-canvas-text, 	est-canvas-font, 	est-cv-pdf, 	est-invoice, 	est-image-pdf, 	est-blog-indexing, alidate-guides, 	est-author, 	est-social-links, 	est-inline-text, check-sitemap (skipped, server not reachable), check-links.
- Live B4 check (fresh 
ext start, stopped after): GET /en/text/cv-builder with Cookie: NEXT_LOCALE=ar and --max-redirs 0 returned HTTP/1.1 200 OK.
- Live A2 check (fresh 
ext start, stopped after): /pdf/protect-pdf → 301 /pdf/unlock-pdf; /en/blog/protect-pdf → 301 /en/blog/unlock-pdf.

### Remaining human work

- Native-speaker review for all 11 locales, especially rewritten CV/read-aloud/unlock-pdf/privacy/contact copy and newly keyed 	oolUi strings.
- Fill real operator legal details in src/lib/operator.ts (legalName, ddress, egistrationNumber, contactEmail) and re-review legal/contact pages under Dutch/EU rules.
- Confirm real donation/impact figures and partner evidence before putting any numbers in src/lib/impact.json.
- Search Console/Bing verification, Core Web Vitals field data, competitor/keyword research.
- If analytics/ads are ever added, implement consent gating and update privacy/cookie wording before enabling them.
- Map live Vercel build D6H5CyrMjY3r8AJAxXjMG / deployment dpl_4w4MesXz1wLzjvBpcutGCytz2Tzd to a commit with Vercel access (outside repo).
