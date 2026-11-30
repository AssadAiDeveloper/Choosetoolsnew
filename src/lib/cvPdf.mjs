/**
 * Pure PDF builder for the CV (resume) export.
 *
 * The export canvas supplies only the background (colours, lines, photo).
 * Every text run is drawn here as REAL visible PDF text with the bundled
 * Arabic-capable Amiri font. pdf-lib/fontkit applies OpenType joining and
 * shaping; runs stay in their original logical order so pdftotext returns
 * Arabic words whole and in the order they were typed (audit B2).
 */
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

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

  let font = null;
  if (fontBytes) {
    try {
      // Full (not per-code-point) encoding is essential: fontkit must see the
      // whole Arabic word to shape joined glyph forms. Normal logical order
      // still extracts correctly via the embedded ToUnicode map.
      font = await doc.embedFont(fontBytes, { subset: true, features: [] });
    } catch (e) {
      console.warn("cvPdf: font embed failed", e);
      font = null;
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
        p.drawText(text, { x, y, size, font, color: colorFromCss(run.color) });
      } catch (e) {
        // A missing glyph must not abort the whole export.
        console.warn("cvPdf: skipped run", JSON.stringify(text.slice(0, 40)), e);
      }
    }
  }

  return doc.save();
}
