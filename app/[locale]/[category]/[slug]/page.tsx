import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { INDEXABLE_LOCALES } from "@/lib/indexing";
import { ogImage, ogImageUrl, ogLocale } from "@/i18n/og";
import { TOOLS, findTool, toolsByCategory, iconTintClass, SITE_URL, SITE_NAME } from "@/lib/tools";
import { TOOL_CONTENT } from "@/lib/toolContent";
import { hasArticle } from "@/lib/blog";
import { ToolHost } from "@/components/ToolHost";
import { ToolIcon } from "@/components/ToolIcon";

interface Params {
  locale: string;
  category: string;
  slug: string;
}

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    TOOLS.map((t) => ({ locale, category: t.category, slug: t.slug }))
  );
}

function pathFor(locale: string, category: string, slug: string) {
  const p = `/${category}/${slug}`;
  return locale === "en" ? p : `/${locale}${p}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { locale, category, slug } = await params;
  const tool = findTool(category, slug);
  if (!tool) return {};
  const t = await getTranslations({ locale, namespace: `tools.${slug}` });
  const langs = Object.fromEntries(
    INDEXABLE_LOCALES.map((l) => [l, pathFor(l, category, slug)])
  );
  return {
    title: `${t("name")} — ${SITE_NAME}`,
    description: t("desc"),
    metadataBase: new URL(SITE_URL),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: t("name"),
      description: t("desc"),
      locale: ogLocale(locale),
      url: pathFor(locale, category, slug),
      images: [ogImage(locale, t("name"))],
    },
    twitter: {
      card: "summary_large_image",
      site: "@choosetools",
      title: t("name"),
      description: t("desc"),
      images: [ogImageUrl(locale)],
    },
    alternates: {
      canonical: pathFor(locale, category, slug),
      languages: { ...langs, "x-default": pathFor("en", category, slug) },
    },
  };
}

export default async function ToolPage({ params }: { params: Promise<Params> }) {
  const { locale, category, slug } = await params;
  setRequestLocale(locale);

  const tool = findTool(category, slug);
  if (!tool) notFound();

  const t = await getTranslations(`tools.${slug}`);
  const tt = await getTranslations("tool");
  const tb = await getTranslations("breadcrumb");
  const tc = await getTranslations("categories");

  const related = toolsByCategory(tool.category).filter((x) => x.slug !== slug).slice(0, 4);
  const relatedNames = await Promise.all(
    related.map(async (r) => ({
      ...r,
      name: (await getTranslations(`tools.${r.slug}`))("name"),
    }))
  );

  const hasGuide = hasArticle(locale, slug);

  const content = TOOL_CONTENT[slug];
  const showContent = locale === "en" || process.env.SHOW_DRAFT_CONTENT === "1";
  const contentRelated = await Promise.all(
    (content?.related ?? []).map(async (relatedSlug) => {
      const other = TOOLS.find((x) => x.slug === relatedSlug);
      if (!other) return null;
      return {
        slug: relatedSlug,
        href: `/${other.category}/${relatedSlug}`,
        name: (await getTranslations(`tools.${relatedSlug}`))("name"),
      };
    })
  );

  const faqs = [
    { q: t("faq1q"), a: t("faq1a") },
    { q: t("faq2q"), a: t("faq2a") },
  ].filter((f) => (f.a || "").trim().length > 0 && (f.q || "").trim().length > 0);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: t("name"),
      description: t("desc"),
      url: SITE_URL + pathFor(locale, category, slug),
      inLanguage: locale,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: tb("home"), item: SITE_URL + (locale === "en" ? "/" : `/${locale}`) },
        { "@type": "ListItem", position: 2, name: tc(`${tool.category}.name`), item: SITE_URL + (locale === "en" ? "" : `/${locale}`) + `/${tool.category}` },
        { "@type": "ListItem", position: 3, name: t("name"), item: SITE_URL + pathFor(locale, category, slug) },
      ],
    },
  ];

  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav aria-label="breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-ink-soft">
        <Link href="/" className="transition hover:text-brand-700">{tb("home")}</Link>
        <span aria-hidden className="select-none">/</span>
        <Link href={`/${tool.category}`} className="transition hover:text-brand-700">{tc(`${tool.category}.name`)}</Link>
        <span aria-hidden className="select-none">/</span>
        <span className="font-medium text-ink">{t("name")}</span>
      </nav>

      <header className="mb-8 text-center">
        <span
          className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl ${iconTintClass(tool)}`}
        >
          <ToolIcon icon={tool.icon} size={30} />
        </span>
        <h1 className="text-3xl font-bold tracking-tight">{t("name")}</h1>
        <p className="mx-auto mt-2 max-w-xl text-slate-600">{t("desc")}</p>
      </header>

      <ToolHost component={tool.component} />

      <section className="mt-14">
        <p className="leading-relaxed text-ink-soft">{t("long")}</p>
      </section>

      {(() => {
        const content = TOOL_CONTENT[slug];
        const show = locale === "en" || process.env.SHOW_DRAFT_CONTENT === "1";
        if (!content || !show) return null;
        return (
          <section className="mt-10 space-y-8">
            <div>
              <h2 className="text-xl font-bold">How to use</h2>
              <ol className="mt-3 list-decimal space-y-1 ps-5 text-ink-soft">
                {content.howTo.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
            <div>
              <h2 className="text-xl font-bold">FAQ</h2>
              <div className="mt-3 space-y-3">
                {content.faqs.map((f, i) => (
                  <details key={i} className="group rounded-card border border-slate-300 bg-surface p-4">
                    <summary className="cursor-pointer font-semibold text-slate-800">{f.q}</summary>
                    <p className="mt-2 text-slate-600">{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
            <div className="text-sm text-ink-soft">
              <p><strong>Limits:</strong> {content.limits}</p>
              <p className="mt-1"><strong>Privacy:</strong> {content.privacy}</p>
            </div>
            {content.related.length > 0 && (
              <div>
                <h2 className="text-xl font-bold">Related tools</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {content.related.map((r) => (
                    <Link
                      key={r}
                      href={`/${tool.category}/${r}`}
                      className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium transition hover:border-brand-500 hover:text-brand-700"
                    >
                      {r}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })()}

      <section className="mt-10">
        <h2 className="text-xl font-bold">{tt("faqTitle")}</h2>
        <div className="mt-4 space-y-4">
          {faqs.map((f, i) => (
            <details
              key={i}
              className="group rounded-card border border-slate-300 bg-surface p-5 open:border-emerald-500 open:bg-emerald-50/20 transition-colors duration-200"
              open={i === 0}
            >
              <summary className="cursor-pointer font-semibold text-slate-800 marker:text-emerald-600">{f.q}</summary>
              <p className="mt-2 leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {hasGuide && (
        <section className="mt-10">
          <Link
            href={`/blog/${slug}`}
            className="flex items-center justify-between gap-4 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-4 transition hover:border-brand-400"
          >
            <span className="text-sm font-semibold text-brand-800">{tt("readGuide")}</span>
            <span aria-hidden className="text-brand-700">→</span>
          </Link>
        </section>
      )}

      {relatedNames.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">{tt("relatedTitle")}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {relatedNames.map((r) => (
              <Link
                key={r.slug}
                href={`/${r.category}/${r.slug}`}
                className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium transition hover:border-brand-500 hover:text-brand-700"
              >
                {r.name}
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
