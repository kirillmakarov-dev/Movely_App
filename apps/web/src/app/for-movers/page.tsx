import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/SafeLink";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = { title: "למובילים" };

const steps = [
  ["01", "צרו פרופיל עסקי", "התחברו, אמתו את הטלפון והוסיפו את פרטי העסק, הנציג ואזורי השירות. אפשר להשתמש בחשבון הלקוח הקיים."],
  ["02", "שלחו לבדיקה ידנית", "צוות האתר יבדוק את פרטי העסק ואת סמכות הנציג. שליחת הפרופיל אינה מהווה אישור; מצב הבדיקה והודעות הצוות יופיעו בפרופיל."],
  ["03", "עיינו בקטלוג לאחר האישור", "סננו בקשות לפי יישובים, סוג הובלה, תאריך ותקציב. ראו תכולה, תנאי גישה ושירותים נדרשים."],
  ["04", "הכירו את גבולות המידע", "הקטלוג אינו כולל פרטי קשר או כתובות מדויקות. רכישת לידים, הצעות ויצירת קשר דרך האתר עדיין אינן זמינות."],
];

export default function ForMoversPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <header className="page-hero bg-sky-50!">
          <div className="site-container grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <p className="eyebrow text-sky-800">נבנה לעסקים בתחום ההובלה</p>
              <h1 className="page-title">פחות זמן על עבודות לא מתאימות.</h1>
              <p className="page-lead text-slate-600!">עיינו בבקשות הובלה מפורטות והתמקדו בעבודות שמתאימות לצוות, לאזור השירות וללוח הזמנים שלכם.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/mover/profile" className="button button-primary button-large">יצירת פרופיל עסקי</Link>
                <Link href="/auth" className="button button-secondary button-large">התחברות כמוביל</Link>
              </div>
              <aside className="mt-6 max-w-xl border-s-2 border-sky-200 ps-4">
                <p className="text-sm font-bold text-sky-800">לפני שמתחילים</p>
                <p className="mt-1 leading-7 text-slate-600">הגישה לקטלוג דורשת עסק מאומת, טלפון מאומת ואישור תנאי השימוש העדכניים. אפשר לבדוק את זמינות ההרשמה בעמוד הפרופיל העסקי.</p>
              </aside>
            </div>
            <figure className="hero-figure">
              <div className="relative aspect-[3/2] overflow-hidden rounded-[20px] bg-stone-200">
                <Image
                  src="/images/mover-at-work.webp"
                  alt="מוביל מסיע שני ארגזים על עגלת משא לעבר רכב הובלה פתוח"
                  fill
                  loading="eager"
                  sizes="(max-width: 1023px) calc(100vw - 32px), (max-width: 1230px) 46vw, 550px"
                  className="hero-image"
                />
              </div>
              <figcaption>תמונה להמחשה שנוצרה בבינה מלאכותית.</figcaption>
            </figure>
          </div>
        </header>

        <section className="section-block">
          <div className="site-container">
            <div className="section-heading"><p className="eyebrow">תהליך העבודה</p><h2>איך Movely עובד עבור מובילים</h2></div>
            <ol className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 md:grid-cols-2">
              {steps.map(([number, title, copy]) => (
                <li key={number} className="bg-white p-7 list-none">
                  <span className="text-sm font-bold tracking-widest text-sky-700">{number}</span>
                  <h3 className="mt-4 text-2xl font-bold">{title}</h3>
                  <p className="mt-3 max-w-md leading-7 text-slate-600">{copy}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section-block bg-sky-50">
          <div className="site-container grid gap-8 md:grid-cols-[.7fr_1.3fr]">
            <p className="eyebrow">המידע שבידיכם</p>
            <div>
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">הבינו את ההובלה לפני הצעד הבא.</h2>
              <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">הקטלוג עוזר להבין מסלול, תכולה ושירותים. הוא אינו מבטיח עבודה, אינו מערכת תשלום ואינו פותח גישה לפרטי הלקוחות.</p>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
