import Image from "next/image";
import { HomeSurvey } from "@/components/HomeSurvey";
import Link from "@/components/SafeLink";
import Icon from "@/components/Icon";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import ResumeMoves from "@/components/ResumeMoves";

const questions = [
  ["צריך להירשם לפני שמתחילים?", "לא. אפשר להתחיל לתאר את ההובלה בלי חשבון. כדי לשמור את הבקשה בשרת צריך להתחבר, ולפני הפרסום צריך גם לאמת את מספר הטלפון."],
  ["אפשר להעביר רק ספה או מקרר?", "כן. בחרו בהובלה קטנה, הוסיפו את הפריטים וציינו מאיפה ולאן צריך להעביר אותם. אין צורך למלא פרטים על דירה שלמה."],
  ["מה אם עדיין לא יודעים את התקציב?", "זה בסדר. בשלב התקציב אפשר לבחור ״לא יודע/ת״. כדאי לתאר את הפריטים והגישה לבניין כדי לעזור למובילים להבין את העבודה."],
  ["האם שליחת בקשה היא הזמנת הובלה?", "לא. בקשה נועדה לתאר את הצורך שלכם. את המחיר הסופי, המועד ותנאי ההובלה מסכמים עם המוביל לפני שמזמינים שירות."],
  ["האם השירות כבר פתוח להזמנות?", "עדיין לא. זו גרסת היכרות שמאפשרת להכיר את תהליך יצירת הבקשה. חיבור למובילים, רכישת פרטי קשר ותשלומים ייפתחו בהמשך."],
];

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="home-hero" aria-labelledby="hero-heading">
          <div className="site-container hero-layout">
            <div className="hero-content">
              <p className="hero-location"><Icon name="pin" />הובלות בישראל</p>
              <h1 id="hero-heading" className="hero-title">מה תרצו <em>להעביר?</em></h1>
              <p className="hero-copy">בחרו סוג הובלה, הוסיפו מסלול ופריטים וקבלו סיכום שאפשר להעתיק. מתחילים בלי להירשם.</p>
              <ResumeMoves />
              <div id="move-types" className="move-options">
                <Link href="/request/new/apartment" className="move-option">
                  <span className="choice-icon"><Icon name="house" /></span>
                  <span><strong>דירה או בית</strong><small>רהיטים, ארגזים ושירותי אריזה</small></span>
                  <Icon name="arrow" />
                </Link>
                <Link href="/request/new/small-move" className="move-option">
                  <span className="choice-icon"><Icon name="box" /></span>
                  <span><strong>הובלה קטנה</strong><small>ספה, מקרר או כמה ארגזים</small></span>
                  <Icon name="arrow" />
                </Link>
              </div>
              <p className="preview-notice"><Icon name="info" />אפשר להכין טיוטה עכשיו. ההזמנות עדיין סגורות.</p>
            </div>
            <Image className="van-illustration" width={680} height={540} src="/images/movely-van.svg" alt="" unoptimized preload />
          </div>
        </section>

        <HomeSurvey />
        <section id="how-it-works" className="section-block preparation-section" aria-labelledby="prepare-heading">
          <div className="site-container">
            <h2 id="prepare-heading">איך מקבלים הצעה</h2>
            <dl className="prepare-list">
              <div><dt>מכינים בקשה</dt><dd>בחרו סוג הובלה והוסיפו מסלול ורשימת פריטים. אפשר להתחיל בלי חשבון ולבדוק את הסיכום לפני הפרסום.</dd></div>
              <div><dt>המוביל בוחר בקשה</dt><dd>לאחר הפרסום, עסקים שנרשמו כמובילים ועברו בדיקה יוכלו לראות את פרטי ההובלה. פרטי הקשר שלכם יישארו מוסתרים בשלב הזה.</dd></div>
              <div><dt>ההצעה מגיעה אליכם</dt><dd>רק מוביל ששילם על גישה לבקשה שלכם יוכל לשלוח לכם הצעה. אתם מחליטים אם להשיב.</dd></div>
            </dl>
          </div>
        </section>

        <section id="questions" className="section-block faq-section" aria-labelledby="faq-heading">
          <div className="site-container faq-layout">
            <div className="section-heading"><h2 id="faq-heading">שאלות נפוצות</h2><Link href="/help" className="inline-link">לעזרה נוספת</Link></div>
            <div className="faq-list">{questions.map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div>
          </div>
        </section>

        <section className="mover-callout">
          <div className="site-container mover-callout-layout">
            <span className="mover-callout-icon"><Icon name="truck" /></span>
            <div><h2>יש לכם עסק להובלות?</h2><p>הכירו את אזור העבודה שאנחנו בונים למובילים, עם בקשות מסודרות לפי מסלול וסוג הובלה.</p></div>
            <Link href="/for-movers" className="button button-light button-large">מידע למובילים <Icon name="arrow" /></Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
