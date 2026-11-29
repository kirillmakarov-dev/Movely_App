import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import "./globals.css";
import LanguageSwitcher, { LanguageProvider } from "@/components/LanguageSwitcher";
import type { Locale } from "@/lib/locale";

const metadataCopy = {
  he: { title: "Movely - הובלות בראש שקט", description: "הכינו בקשת הובלה בישראל לדירה שלמה או לפריטים בודדים.", image: "Movely, שירות לתכנון הובלה" },
  en: { title: "Movely - Moving made clearer", description: "Plan a home move or a furniture delivery in Israel. Prepare your route, inventory and moving date.", image: "Movely moving service" },
  ru: { title: "Movely - Переезд без лишних хлопот", description: "Подготовьте заявку на квартирный переезд или перевозку отдельных вещей в Израиле. Укажите маршрут, список вещей и дату.", image: "Movely, сервис для организации переезда" },
};
function requestLocale(value: string | null): Locale { return value === "en" || value === "ru" ? value : "he"; }

export async function generateMetadata(): Promise<Metadata> {
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  const baseUrl = host ? `${protocol}://${host}` : "http://localhost:3000";
  const copy = metadataCopy[requestLocale(headerList.get("x-movely-locale"))];

  return {
    metadataBase: new URL(baseUrl),
    title: {
      default: copy.title,
      template: "%s | Movely",
    },
    description: copy.description,
    openGraph: {
      title: copy.title,
      description: copy.description,
      images: [
        {
          url: "/og.png",
          width: 1731,
          height: 909,
          alt: copy.image,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.title,
      description: copy.description,
      images: ["/og.png"],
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
  return (
    <html lang={locale} dir={locale === "he" ? "rtl" : "ltr"} className="h-full">
      <body className="min-h-full text-slate-950">
        <LanguageProvider currentLocale={locale} currentPath={currentPath}>
          <div className="locale-bar"><div className="site-container"><LanguageSwitcher /></div></div>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
