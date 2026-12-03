import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { ogImage, ogLocale } from "@/i18n/og";
import { SITE_NAME, SITE_URL } from "@/lib/tools";
import { OPERATOR } from "@/lib/operator";
import impact from "@/lib/impact.json";

type PageSlug = "about" | "contact" | "privacy" | "terms";

export function staticPageParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function staticPageMetadata(
  locale: string,
  page: PageSlug
): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: "pages" });
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  const body = t.raw(`${page}.body`) as string[];
  const pageTitle = t(`${page}.title`);
  const title = pageTitle.includes(SITE_NAME) ? pageTitle : `${pageTitle} · ${SITE_NAME}`;
  const description = body[0]?.slice(0, 160);
  return {
    title,
    description,
    metadataBase: new URL(SITE_URL),
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      locale: ogLocale(locale),
      url: `${prefix}/${page}`,
      images: [ogImage(locale, title)],
    },
    alternates: {
      canonical: `${SITE_URL}${prefix}/${page}`,
      languages: {
        ...Object.fromEntries(
          routing.locales.map((l) => [
            l,
            `${SITE_URL}${l === routing.defaultLocale ? "" : `/${l}`}/${page}`,
          ])
        ),
        // Pages that declare `alternates` replace the layout's copy outright,
        // so without this the four static pages shipped hreflang with no
        // x-default while every other page had one.
        "x-default": `${SITE_URL}/${page}`,
      },
    },
  };
}

export async function StaticPage({ locale, page }: { locale: string; page: PageSlug }) {
  setRequestLocale(locale);
  const t = await getTranslations("pages");
  // Privacy copy source: messages/<locale>.json → pages.privacy.body. If
  // analytics or advertising is ever introduced, a consent mechanism must be
  // added before it runs and this copy must be updated to describe it.
  const body = (t.raw(`${page}.body`) as string[]).map((paragraph) =>
    paragraph.replace(/ChooseTools/g, OPERATOR.displayName)
  );
  const impactStatus = impact.status[locale as keyof typeof impact.status] ?? impact.status.en;

  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-ink">{t(`${page}.title`)}</h1>
      <div className="mt-6 space-y-4">
        {body.map((paragraph, i) => {
          if (paragraph.startsWith("## ")) {
            return (
              <h2 key={i} className="mt-8 text-xl font-semibold text-ink">
                {paragraph.replace(/^## /, "")}
              </h2>
            );
          }
          if (paragraph.startsWith("- ")) {
            return (
              <ul key={i} className="ml-6 list-disc space-y-1 text-ink-soft">
                <li>{paragraph.replace(/^- /, "")}</li>
              </ul>
            );
          }
          return (
            <p key={i} className="leading-relaxed text-ink-soft">{paragraph}</p>
          );
        })}
        {page === "about" && (
          <p className="leading-relaxed text-ink-soft">{impactStatus}</p>
        )}
      </div>
    </article>
  );
}
