import { routing } from "../i18n/routing";

const LOCALES = routing.locales;

/** True when the URL itself carries a supported locale prefix. Such a prefix
 *  is authoritative; a saved NEXT_LOCALE cookie must never cause a redirect. */
export function hasExplicitLocale(pathname: string): boolean {
  return new RegExp(`^\\/(${LOCALES.join("|")})(?=\\/|$)`).test(pathname);
}

/** Legacy protect-pdf URLs keep their own locale prefix and move permanently
 *  to unlock-pdf. Both the unprefixed default-locale form and the explicit
 *  /en form are covered because both existed in the wild. */
export function legacyRedirect(pathname: string): string | null {
  const match = pathname.match(
    new RegExp(`^(\\/(?:${LOCALES.join("|")})?)?\\/(pdf|blog)\\/protect-pdf\\/?$`)
  );
  if (!match) return null;
  const [, prefix, kind] = match;
  return `${prefix || ""}/${kind}/unlock-pdf`;
}
