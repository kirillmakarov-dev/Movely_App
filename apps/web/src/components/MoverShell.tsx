"use client";

import Link from "@/components/SafeLink";
import Icon from "@/components/Icon";
import { useCurrentPage } from "@/components/LanguageSwitcher";

const navigation = [
  ["/mover", "לוח בקרה"],
  ["/mover/requests", "שוק הבקשות"],
  ["/mover/profile", "פרופיל עסקי"],
  ["/account/support", "פניות ועזרה אישית"],
];

export default function MoverShell({ children }: { children: React.ReactNode }) {
  const current = useCurrentPage();
  const icons = ["house", "box", "user", "help"] as const;
  const brand = <Link href="/" className="brand-mark">
    <span className="brand-symbol"><Icon name="box" /></span><span>movely<span className="brand-dot">.</span></span>
  </Link>;
  return (
    <div className="min-h-dvh bg-slate-100 lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="hidden bg-slate-950 p-6 text-white lg:flex lg:flex-col">
        {brand}
        <p className="mt-2 text-xs font-bold uppercase tracking-widest text-sky-300">עסק מובילים</p>
        <nav className="business-navigation mt-10 grid" aria-label="ניווט עסקי למובילים">
          {navigation.map(([href, label], index) => (
            <Link key={href} href={href} aria-current={current === href ? "page" : undefined}
              className="min-h-12 rounded-lg px-4 py-3 font-bold text-slate-300 transition hover:bg-slate-800 hover:text-white">
              <Icon name={icons[index]} width="20" height="20" />{label}
            </Link>
          ))}
        </nav>
        <Link href="/for-movers" className="mt-auto text-sm text-slate-400 hover:text-white">חזרה לעמוד המובילים</Link>
      </aside>

      <div className="min-w-0">
        <header className="business-header flex min-h-18 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-10">
          <div className="lg:hidden">
            {brand}
            <p className="text-[10px] font-bold uppercase tracking-widest text-sky-700">עסק מובילים</p>
          </div>
          <p className="hidden text-sm text-slate-500 lg:block">סביבת העבודה העסקית</p>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/account/support" className="button button-ghost"><Icon name="help" width="18" height="18" />עזרה אישית</Link>
            <Link href="/auth" className="button button-ghost"><Icon name="user" width="18" height="18" />אזור החשבון</Link>
          </div>
        </header>
        <main id="main-content" className="px-4 py-8 pb-24 sm:px-6 lg:px-10 lg:pb-10">{children}</main>
      </div>

      <nav className="business-navigation mover-mobile fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-slate-200 bg-white px-2 pt-1 pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="ניווט נייד למובילים">
        {[
          ["/mover", "בית"],
          ["/mover/requests", "בקשות"],
          ["/mover/profile", "פרופיל"],
        ].map(([href, label], index) => <Link key={href} href={href} aria-current={current === href ? "page" : undefined}
          className="flex min-h-16 items-center justify-center text-sm font-bold text-slate-700">
          <Icon name={icons[index]} width="20" height="20" />{label}
        </Link>)}
      </nav>
    </div>
  );
}
