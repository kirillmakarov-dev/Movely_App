import Icon from "@/components/Icon";
import { localeHref } from "@/lib/locale";
import Link from "@/components/SafeLink";

const footerLinks = [
  { href: "/#how-it-works", label: "איך זה עובד" },
  { href: "/for-movers", label: "למובילים" },
  { href: "/terms", label: "תנאי שימוש" },
  { href: "/privacy", label: "פרטיות" },
  { href: "/help", label: "עזרה ויצירת קשר" },
  { href: "/accessibility", label: "נגישות" },
];

export default function SiteFooter() {
  // Share the public front page only. Never forward a request URL or a referral query.
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const page = process.env.NEXT_PUBLIC_FACEBOOK_PAGE?.trim();
  const share = origin && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/?$/i.test(origin)
    ? "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(new URL(localeHref("/"), origin).href)
    : null;
  return (
    <footer className="border-t border-slate-200 bg-white text-slate-950">
      <div className="site-container grid gap-10 py-12 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <Link href="/" className="brand-mark" aria-label="דף הבית של Movely">
            <span className="brand-symbol"><Icon name="box" /></span><span dir="ltr">movely<span className="brand-dot">.</span></span>
          </Link>
          <p className="mt-4 max-w-md text-sm leading-6 text-slate-600">
            דרך ברורה יותר לתאר את ההובלה שלכם ולהתחבר לעסקי הובלה מתאימים.
          </p>
          <div className="flex flex-wrap gap-x-5">
            {page && /^[a-zA-Z0-9][a-zA-Z0-9.]{3,78}[a-zA-Z0-9]$/.test(page) &&
              <a className="inline-link" href={`https://www.facebook.com/${page}`} target="_blank" rel="noopener noreferrer">Movely ב-Facebook</a>}
            {share && <a className="inline-link" href={share} target="_blank" rel="noopener noreferrer">שיתוף האתר ב-Facebook</a>}
          </div>
        </div>
        <nav className="flex max-w-xl flex-wrap gap-x-6 gap-y-3" aria-label="ניווט תחתון">
          {footerLinks.map((item) => (
            <Link key={item.label} href={item.href} className="inline-flex min-h-11 items-center text-sm text-slate-700 transition hover:text-sky-800 hover:underline">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
