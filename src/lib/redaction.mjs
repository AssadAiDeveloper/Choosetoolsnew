// Shared helpers for PDF redaction. Keeping the geometry and the PDF assembly
// in plain .mjs modules lets the Node test suite exercise the same code the
// browser component uses (see scripts/test-redaction.mjs).
//
// The output is built from rendered page images. A black rectangle drawn on
// top of a text operator would only hide the word visually — the original
// text would still be inside the file. Rasterising the page is what actually
// removes the hidden data, at the cost of the rest of the page no longer
// being searchable or selectable.

/**
 * Convert pdf.js text items that contain one of `terms` into rectangles in
 * canvas pixels. `viewport` must be the viewport used to render the page and
 * `scale` the scale passed to getViewport().
 */
export function findRedactionRects(items, viewport, scale, terms) {
  const rects = [];
  const pageHeightPt = viewport.height / scale;
  for (const item of items) {
    const str = "str" in item ? item.str : "";
    if (!str) continue;
    const lower = str.toLowerCase();
    const term = terms.find((t) => lower.includes(t));
    if (!term) continue;
    const tr = item.transform;
    const x = tr[4] * scale;
    const baselineY = (pageHeightPt - tr[5]) * scale;
    const h = (item.height || 10) * scale;
    const w = item.width || 0;
    rects.push({
      x,
      y: baselineY - h - 1,
      w: w * scale,
      h: h + 2,
      term,
    });
  }
  return rects;
}

/** Build a PDF whose pages are the supplied JPEG renderings. */
export async function buildRedactedPdf(pages) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  for (const page of pages) {
    const image = await doc.embedJpg(page.jpegBytes);
    const pdfPage = doc.addPage([page.widthPt, page.heightPt]);
    pdfPage.drawImage(image, {
      x: 0,
      y: 0,
      width: page.widthPt,
      height: page.heightPt,
    });
  }
  return doc.save();
}
