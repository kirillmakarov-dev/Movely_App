"use client";

import { useRef, useState } from "react";
import { buildMoverMessage, hasMessageDetails } from "../../move-message/message";
import type { FormState } from "../features/request-flow/request-flow-types";
import type { Locale } from "../lib/locale";

const languages = { he: "עברית", en: "English", ru: "Русский" } as const;
const words = {
  he: { title: "הודעה למוביל", language: "שפת ההודעה", preview: "נוסח להעתקה", copy: "העתקת ההודעה", copied: "ההודעה הועתקה.", manual: "סמנו את הטקסט והעתיקו אותו.", note: "רק אתם בוחרים למי לשלוח. כתובות מדויקות, תקציב והערות נשארים בטופס. יישובים ושמות פריטים שהקלדתם נשארים בשפת המקור." },
  en: { title: "Message for a mover", language: "Message language", preview: "Message preview", copy: "Copy message", copied: "Message copied.", manual: "Select the text and copy it.", note: "You choose who receives it. Street addresses, budget and notes stay in the form. Place names and custom item names stay as entered." },
  ru: { title: "Сообщение для перевозчика", language: "Язык сообщения", preview: "Текст сообщения", copy: "Скопировать сообщение", copied: "Сообщение скопировано.", manual: "Выделите текст и скопируйте его.", note: "Вы сами выбираете получателя. Точные адреса, бюджет и заметки остаются в форме. Города и собственные названия вещей сохраняются как введены." },
};

function CopyPreview({ text, language, locale }: { text: string; language: Locale; locale: Locale }) {
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const t = words[locale];
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus("manual");
    }
  }
  return <>
    <textarea ref={field} aria-label={t.preview} readOnly rows={Math.min(12, Math.max(4, text.split("\n").length))}
      value={text} lang={language} dir={language === "he" ? "rtl" : "ltr"} />
    <p className="text-sm leading-6 text-slate-600">{t.note}</p>
    <div className="message-actions"><button type="button" className="button button-secondary" onClick={copy}>{t.copy}</button>
      <span role="status">{status && t[status]}</span></div>
  </>;
}
export default function MoverMessage({ form, locale }: { form: FormState; locale: Locale }) {
  const [language, setLanguage] = useState<Locale>("he");
  const [expanded, setExpanded] = useState(false);
  if (!hasMessageDetails(form)) return null;
  const t = words[locale];
  const text = expanded ? buildMoverMessage(form, language) : "";
  return <details className="mover-message" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{t.title}</summary>
    {expanded && <div className="message-body">
      <label>{t.language}
        <select value={language} onChange={event => setLanguage(event.target.value as Locale)}>
          {(Object.keys(languages) as Locale[]).map(code => <option key={code} value={code} lang={code}>{languages[code]}</option>)}
        </select>
      </label>
      <CopyPreview key={text} text={text} language={language} locale={locale} />
    </div>}
  </details>;
}
