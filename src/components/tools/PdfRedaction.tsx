"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { FileDropzone } from "../FileDropzone";
import { Processing, ErrorBox, PrimaryButton, ResultCard } from "../ToolShell";
import { downloadBlob, formatBytes } from "@/lib/download";
import { canvasToBlob } from "@/lib/canvas";
import { findRedactionRects, buildRedactedPdf } from "@/lib/redaction.mjs";
import { PdfPreview } from "./PdfPreview";

const SCALE = 2;

export default function PdfRedaction() {
  const t = useTranslations("tool");
  const [keywords, setKeywords] = useState("");
  const [stage, setStage] = useState<"pick" | "busy" | "done" | "error">("pick");
  const [out, setOut] = useState<Blob | null>(null);
  const [count, setCount] = useState(0);

  const run = async (file: File) => {
    setStage("busy");
    try {
      const terms = keywords.split(/[,\n]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (!terms.length) {
        setStage("pick");
        return;
      }
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url
      ).toString();
      const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const pages: { jpegBytes: ArrayBuffer; widthPt: number; heightPt: number }[] = [];
      let total = 0;

      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const viewport = page.getViewport({ scale: SCALE });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext("2d")!;
        await page.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof page.render>[0]).promise;
        const content = await page.getTextContent();
        const rects = findRedactionRects(content.items, viewport, SCALE, terms);
        ctx.fillStyle = "#000";
        for (const r of rects) {
          ctx.fillRect(r.x, r.y, r.w, r.h);
          total++;
        }
        const jpeg = await canvasToBlob(canvas, "image/jpeg", 0.9);
        pages.push({
          jpegBytes: await jpeg.arrayBuffer(),
          widthPt: viewport.width / SCALE,
          heightPt: viewport.height / SCALE,
        });
      }

      const bytes = await buildRedactedPdf(pages);
      setCount(total);
      setOut(new Blob([bytes as unknown as ArrayBuffer], { type: "application/pdf" }));
      setStage("done");
    } catch {
      setStage("error");
    }
  };

  const reset = () => { setOut(null); setStage("pick"); };

  if (stage === "busy") return <Processing />;
  if (stage === "error") return <ErrorBox onReset={reset} />;
  if (stage === "done" && out)
    return (
      <ResultCard onReset={reset}>
        <PdfPreview blob={out} />
        <p className="font-mono text-sm text-ink-soft">
          {t("redactionCount", { count, size: formatBytes(out.size) })}
        </p>
        <p className="mt-1 text-xs text-ink-soft">{t("redactionRasterNote")}</p>
        <PrimaryButton className="mt-3" onClick={() => downloadBlob(out, "redacted.pdf")}>{t("download")}</PrimaryButton>
      </ResultCard>
    );

  return (
    <div className="space-y-4">
      <div className="rounded-card border border-line bg-surface p-4">
        <span className="mb-1 block text-xs font-medium text-ink-soft">{t("redactionSearchLabel")}</span>
        <textarea dir="auto" value={keywords} onChange={(e) => setKeywords(e.target.value)} rows={3}
          placeholder={t("redactionPlaceholder")}
          className="w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100" />
      </div>
      <FileDropzone accept="application/pdf" onFiles={(f) => run(f[0])} />
      <p className="font-mono text-[11px] text-red-600">{t("redactionRasterNote")}</p>
    </div>
  );
}
