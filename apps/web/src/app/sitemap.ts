import type { MetadataRoute } from "next";
import { languageHref } from "@/lib/locale-routing";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.NEXT_PUBLIC_SITE_URL;
  if (!origin) return [];
  const languages = ["he", "en", "ru"] as const;
  return ["/", "/for-movers", "/help", "/accessibility", "/terms", "/privacy"].flatMap(path => {
    const url = (locale: typeof languages[number]) => new URL(languageHref(path, locale), origin).href;
    const alternates = { languages: { he: url("he"), en: url("en"), ru: url("ru"), "x-default": url("he") } };
    return languages.map(locale => ({ url: url(locale), alternates }));
  });
}
