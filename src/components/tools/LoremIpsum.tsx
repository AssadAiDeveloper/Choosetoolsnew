"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CopyButton } from "./TextAreas";
import { PrimaryButton } from "../ToolShell";

type Mode = "latin" | "arabic";

const LATIN_WORDS = ("lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor " +
  "incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation " +
  "ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit " +
  "voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non " +
  "proident sunt culpa qui officia deserunt mollit anim id est laborum").split(" ");

// Arabic placeholder words for RTL mockups (audit: Arabic designers need
// Arabic filler text, not Latin lorem ipsum forced into an LTR container).
const ARABIC_WORDS = ("في البداية كان المكان هادئا والسماء صافية والطريق ممتدا أمام المسافرين " +
  "تفاصيل صغيرة تصنع الفرق في التصميم وتجعل النص قريبا من القارئ " +
  "الصفحة التالية تحمل عنوانا واضحا وفقرات قصيرة تسهّل القراءة على الشاشات المختلفة " +
  "الاختبار الجيد يكشف مشاكل المحاذاة والاتجاه قبل الاعتماد على النص النهائي " +
  "صور تجريبية وألوان بسيطة تساعد على تقييم التخطيط دون تشتيت الانتباه").split(" ");

function sentence(words: string[]): string {
  const len = 8 + Math.floor(Math.random() * 10);
  const picked = Array.from({ length: len }, () => words[Math.floor(Math.random() * words.length)]);
  return picked[0][0].toUpperCase() + picked.join(" ").slice(1) + ".";
}

function paragraph(words: string[]): string {
  return Array.from({ length: 4 + Math.floor(Math.random() * 3) }, () => sentence(words)).join(" ");
}

export default function LoremIpsum() {
  const locale = useLocale();
  const t = useTranslations("tool");
  const [mode, setMode] = useState<Mode>(locale === "ar" ? "arabic" : "latin");
  const [count, setCount] = useState(3);
  const [text, setText] = useState("");

  const generate = () => {
    const words = mode === "arabic" ? ARABIC_WORDS : LATIN_WORDS;
    setText(Array.from({ length: count }, () => paragraph(words)).join("\n\n"));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <PrimaryButton onClick={generate}>{t("run")}</PrimaryButton>
        <label className="flex items-center gap-3 text-sm font-medium">
          {t("loremModeLabel")}
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as Mode)}
            className="rounded-lg border border-line bg-surface px-2 py-1 text-sm"
          >
            <option value="arabic">{t("loremArabic")}</option>
            <option value="latin">{t("loremLatin")}</option>
          </select>
        </label>
        <label className="flex items-center gap-3 text-sm font-medium">
          {locale === "ar" ? "عدد الفقرات" : locale === "es" ? "Párrafos" : "Paragraphs"}
          <input type="range" min={1} max={10} value={count} onChange={(e) => setCount(+e.target.value)} className="accent-brand-600" />
          <span className="w-6 font-mono text-brand-700">{count}</span>
        </label>
        {text && <CopyButton text={text} />}
      </div>
      {text && (
        <div dir={mode === "arabic" ? "rtl" : "ltr"} className="whitespace-pre-wrap rounded-card border border-line bg-surface p-5 text-sm leading-relaxed text-ink-soft">{text}</div>
      )}
    </div>
  );
}
