import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./src/i18n/routing";
import { hasExplicitLocale, legacyRedirect } from "./src/lib/routingRedirects";

const intl = createMiddleware(routing);

// next-intl's `as-needed` mode redirects an explicitly prefixed default
// locale (/en/...) to the unprefixed URL. That is correct for canonicalisation
// of internal links, but a URL the visitor typed or followed must stay on the
// locale it names (audit B4). Such requests go through a second middleware
// instance configured as `always`, which serves /en/... in place with no
// redirect. The dismissible language suggestion banner handles a disagreeing
// NEXT_LOCALE cookie instead of redirecting.
const explicitLocaleIntl = createMiddleware({
  ...routing,
  localePrefix: "always",
});

export default function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const legacy = legacyRedirect(pathname);
  if (legacy) {
    const target = request.nextUrl.clone();
    target.pathname = legacy;
    return NextResponse.redirect(target, 301);
  }

  const response = hasExplicitLocale(pathname) ? explicitLocaleIntl(request) : intl(request);
  if (response) {
    const locale = pathname.match(/^\/(ar|es|nl|fr|de|ru|hi|id|tr|pt|en)(?=\/|$)/)?.[1] ?? "en";
    response.headers.set("Content-Language", locale);
  }
  return response;
}

export const config = {
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
