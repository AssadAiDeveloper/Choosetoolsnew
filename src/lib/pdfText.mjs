/**
 * Explicit PDF text anchoring for pdf-lib tools.
 *
 * Canvas tools have a real direction bug on RTL pages. pdf-lib does not inherit
 * page direction, but the old call sites still computed x by hand using
 * "start"/"end"-style logic. This helper keeps one audited implementation with
 * only left/center/right anchors, so an RTL page cannot move text off the page.
 */

const ALLOWED_ALIGNS = new Set(["left", "center", "right"]);

/**
 * Draw text on a PDF page using an explicit anchor.
 * @param {object} page pdf-lib PDFPage
 * @param {string} text
 * @param {object} opts
 * @returns {{x: number, width: number}}
 */
export function drawPdfText(page, text, opts) {
  const align = opts.align ?? "left";
  if (!ALLOWED_ALIGNS.has(align)) {
    throw new Error(`unsupported PDF text align: ${align}`);
  }
  const { font, size, pageWidth, pad = 0 } = opts;
  const width = font.widthOfTextAtSize(text, size);
  let x = opts.x ?? pad;
  if (align === "center") x = (pageWidth - width) / 2;
  else if (align === "right") x = pageWidth - pad - width;

  page.drawText(text, {
    x,
    y: opts.y,
    size,
    font,
    color: opts.color,
    ...(opts.opacity !== undefined ? { opacity: opts.opacity } : {}),
    ...(opts.rotate !== undefined ? { rotate: opts.rotate } : {}),
  });
  return { x, width };
}
