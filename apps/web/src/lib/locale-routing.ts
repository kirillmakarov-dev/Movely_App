import type { Locale } from "./locale";

export function languageHref(path: string, locale: Locale): string {
  const unprefixed = path.replace(/^\/(en|ru)(?=\/|\?|#|$)/, "");
  const normalized = unprefixed.startsWith("/") ? unprefixed : `/${unprefixed}`;
  if (locale === "he") return normalized;
  const suffix = normalized.replace(/^\/(?=[?#]|$)/, "");
  return `/${locale}${suffix}`;
}
