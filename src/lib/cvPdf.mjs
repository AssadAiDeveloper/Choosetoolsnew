/**
 * Pure PDF builder for the CV (resume) export.
 *
 * The export canvas supplies only the background (colours, lines, photo).
 * Every text run is drawn here as REAL visible PDF text with the bundled
 * Arabic-capable Amiri font. pdf-lib/fontkit applies OpenType joining and
 * shaping, so the visible glyphs stay correctly connected.
 *
 * Extraction uses a separate invisible text layer drawn from the original
 * logical string. The visible run is marked as `/Artifact` so extractors
 * ignore the shaped glyph sequence instead of returning a second (possibly
 * visual-order) copy. This is deliberate: Poppler bidi-reverses non-empty
 * `/ActualText` values for RTL strings, which would reproduce the bug.
 */
import {
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFOperator,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setTextRenderingMode,
  TextRenderingMode,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

const EMPTY_ACTUAL_TEXT = PDFHexString.fromText("");

// Poppler skips spans with an empty /ActualText; pdf.js ignores /Artifact
// marked content when asked to include marked-content boundaries. Both marks
// keep the shaped visible run out of text extraction without changing paint.
function beginExcludedText(dict) {
  return [
    PDFOperator.of("BDC", [PDFName.of("Span"), dict]),
    PDFOperator.of("BMC", [PDFName.of("Artifact")]),
  ];
}

function endExcludedText() {
  return [PDFOperator.of("EMC", []), PDFOperator.of("EMC", [])];
}

export function sortRuns(runs, isRtl) {
  const norm = runs.map((r, idx) => ({
    text: String(r.text ?? ""),
    x: Number(r.x) || 0,
    y: Number(r.y) || 0,
    size: Math.max(6, Number(r.size) || 12),
    weight: r.weight ?? "400",
    family: r.family ?? "Amiri, sans-serif",
    align: r.align ?? (isRtl ? "right" : "left"),
    direction: r.direction ?? (isRtl ? "rtl" : "ltr"),
    color: r.color ?? "#000000",
    _idx: idx,
  })).filter((r) => r.text.trim().length > 0);

  const lines = [];
  for (const r of norm) {
    const tol = Math.max(4, r.size * 0.5);
    let line = lines.find((l) => Math.abs(l.y - r.y) <= tol);
    if (!line) { line = { y: r.y, items: [] }; lines.push(line); }
    line.items.push(r);
    line.y = (line.y * (line.items.length - 1) + r.y) / line.items.length;
  }
  lines.sort((a, b) => a.y - b.y);
  for (const line of lines) {
    // Keep insertion order within a line. Reversing Arabic here makes
    // extraction return visually reversed text; normal order extracts in the
    // logical order a recruiter expects.
    line.items.sort((a, b) => a._idx - b._idx);
  }
  return lines.flatMap((l) => l.items);
}

function colorFromCss(value) {
  const s = String(value || "#000000").trim();
  const hex = s.startsWith("#") ? s.slice(1) : s;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) return rgb(0, 0, 0);
  return rgb(
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255
  );
}

export async function buildCvPdf({ pages, pageSizePt, isRtl, fontBytes }) {
  const [ptW, ptH] = pageSizePt || [595.28, 841.89];
  const PX_W = 1654, PX_H = 2339;
  const sx = ptW / PX_W;
  const sy = ptH / PX_H;

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const excludedFromExtraction = doc.context.obj({ ActualText: EMPTY_ACTUAL_TEXT });

  let font = null;
  let extractionFont = null;
  if (fontBytes) {
    try {
      // Full (not per-code-point) encoding is essential: fontkit must see the
      // whole Arabic word to shape joined glyph forms. Normal logical order
      // still extracts correctly via the embedded ToUnicode map.
      font = await doc.embedFont(fontBytes, { subset: true, features: [] });
      // Required ligatures (rlig) create contextual glyphs whose `codePoints`
      // array is empty in fontkit. pdf-lib then emits an empty `<...> <>`
      // ToUnicode entry, so extractors return a control character (seen as
      // "X" in "الخبرات العملية"). The invisible layer only exists for
      // extraction, so it uses the same font with rlig disabled: every glyph
      // retains a real code point and the ToUnicode map stays exact. The
      // visible run keeps the fully shaped font above, so rendering is
      // unchanged.
      extractionFont = await doc.embedFont(fontBytes, {
        subset: true,
        features: { rlig: false },
      });
    } catch (e) {
      console.warn("cvPdf: font embed failed", e);
      font = null;
      extractionFont = null;
    }
  }

  for (const page of pages) {
    const p = doc.addPage([ptW, ptH]);
    const png = await doc.embedPng(page.png);
    p.drawImage(png, { x: 0, y: 0, width: ptW, height: ptH });

    if (!font) continue;
    const runs = sortRuns(page.runs || [], !!isRtl);

    for (const run of runs) {
      const text = String(run.text);
      if (!text.trim()) continue;
      const size = run.size * sy;
      let width = 0;
      try { width = font.widthOfTextAtSize(text, size); } catch { width = 0; }

      let x = run.x * sx;
      if (run.align === "right" || run.align === "end") x -= width;
      else if (run.align === "center") x -= width / 2;
      const y = ptH - run.y * sy;

      try {
        const color = colorFromCss(run.color);

        // Invisible logical-order layer. It uses the rlig-free embedding so
        // its ToUnicode map yields the exact string the user typed, while
        // `3 Tr` keeps it off the rendered page.
        p.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible));
        p.drawText(text, { x, y, size, font: extractionFont || font, color });
        p.pushOperators(setTextRenderingMode(TextRenderingMode.Fill), popGraphicsState());

        // Visible shaped run. /Artifact tells extractors to skip this
        // visual-order glyph sequence; the invisible layer is the only text.
        p.pushOperators(...beginExcludedText(excludedFromExtraction));
        p.drawText(text, { x, y, size, font, color });
        p.pushOperators(...endExcludedText());
      } catch (e) {
        // A missing glyph must not abort the whole export.
        console.warn("cvPdf: skipped run", JSON.stringify(text.slice(0, 40)), e);
      }
    }
  }

  return doc.save();
}
