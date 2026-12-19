import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import "./globals.css";
import FirstVisitSurvey from "../../acquisition/FirstVisitSurvey";
import { HomeSurveyProvider } from "@/components/HomeSurvey";
import LanguageSwitcher, { LanguageProvider } from "@/components/LanguageSwitcher";
import type { Locale } from "@/lib/locale";
import { languageHref } from "@/lib/locale-routing";

const metadataCopy = {
  he: { title: "Movely - הובלות בראש שקט", description: "הכינו בקשת הובלה בישראל לדירה שלמה או לפריטים בודדים.", image: "מה תרצו להעביר? משאית הובלה של Movely עם ארגזים ועציץ" },
  en: { title: "Movely - Moving made clearer", description: "Plan a home move or a furniture delivery in Israel. Prepare your route, inventory and moving date.", image: "What are you moving? A Movely truck carrying boxes and a plant" },
  ru: { title: "Movely - Переезд без лишних хлопот", description: "Подготовьте заявку на квартирный переезд или перевозку отдельных вещей в Израиле. Укажите маршрут, список вещей и дату.", image: "Что нужно перевезти? Грузовик Movely с коробками и растением" },
};
function requestLocale(value: string | null): Locale { return value === "en" || value === "ru" ? value : "he"; }

export async function generateMetadata(): Promise<Metadata> {
  const headerList = await headers();
  const host = headerList.get("host") ?? "";
  const protocol = headerList.get("x-forwarded-proto") === "https" ? "https" : "http";
  const baseUrl = process.env.MOVELY_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL ||
    (/^[a-z0-9.-]+(?::[0-9]{1,5})?$/i.test(host) ? `${protocol}://${host}` : "http://localhost:3000");
  const locale = requestLocale(headerList.get("x-movely-locale"));
  const copy = metadataCopy[locale];
  const path = languageHref((headerList.get("x-movely-path") ?? "/").split("?")[0], "he");
  const publicPage = ["/", "/for-movers", "/help", "/accessibility", "/terms", "/privacy"].includes(path);

  return {
    metadataBase: new URL(baseUrl),
    robots: publicPage ? undefined : { index: false, follow: false },
    title: {
      default: copy.title,
      template: "%s | Movely",
    },
    description: copy.description,
    alternates: publicPage ? {
      canonical: languageHref(path, locale),
      languages: { he: path, en: languageHref(path, "en"), ru: languageHref(path, "ru"), "x-default": path },
    } : undefined,
    openGraph: {
      type: "website",
      siteName: "Movely",
      locale: { he: "he_IL", en: "en_US", ru: "ru_RU" }[locale],
      url: publicPage ? languageHref(path, locale) : languageHref("/", locale),
      title: copy.title,
      description: copy.description,
      images: [
        {
          url: `/og-${locale}.png`,
          width: 1200,
          height: 630,
          alt: copy.image,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.title,
      description: copy.description,
      images: [{ url: `/og-${locale}.png`, alt: copy.image }],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  const requestHeaders = await headers();
  const locale = requestLocale(requestHeaders.get("x-movely-locale"));
  const currentPath = requestHeaders.get("x-movely-path") ?? "/";
  const home = languageHref(currentPath.split("?")[0], "he") === "/";
  const cookies = (requestHeaders.get("cookie") ?? "").split(/;\s*/);
  const invitation = cookies.includes("mv_invited=later")
    ? home ? "later" : "hidden"
    : !cookies.includes("mv_invited=1") || cookies.some(item => item.startsWith("mv_invite=")) ? "invite" : "hidden";
  return (
    <html lang={locale} dir={locale === "he" ? "rtl" : "ltr"} className="h-full">
      <body className="min-h-full text-slate-950">
        <LanguageProvider currentLocale={locale} currentPath={currentPath}>
          <div className="locale-bar"><div className="site-container"><LanguageSwitcher /></div></div>
          <HomeSurveyProvider locale={locale} invitation={home ? invitation : "hidden"}>
            {children}
          </HomeSurveyProvider>
          {!home && <FirstVisitSurvey locale={locale} invitation={invitation} />}
        </LanguageProvider>
      </body>
    </html>
  );
}
