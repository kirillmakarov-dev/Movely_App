"use client";

import { useRef, useState } from "react";
import Icon from "./Icon";
import { buildMoverMessage, hasMessageDetails } from "../../move-message/message";
import type { FormState } from "../features/request-flow/request-flow-types";
import type { Locale } from "../lib/locale";

const languages = { he: "עברית", en: "English", ru: "Русский" } as const;
const words = {
  "he": {
    "title": "סיכום הבקשה שלי",
    "language": "שפת הסיכום",
    "preview": "תצוגת הסיכום",
    "copy": "העתקת הסיכום",
    "copied": "הסיכום הועתק.",
    "manual": "סמנו את הטקסט והעתיקו אותו.",
    "note": "הסיכום נועד לבדיקה אישית. כתובות מדויקות, תקציב והערות נשארים בטופס."
  },
  "en": {
    "title": "My request summary",
    "language": "Summary language",
    "preview": "Request summary",
    "copy": "Copy summary",
    "copied": "Summary copied.",
    "manual": "Select the text and copy it.",
    "note": "Use this summary to review your move. Street addresses, budget and notes stay in the form."
  },
  "ru": {
    "title": "Сводка моей заявки",
    "language": "Язык сводки",
    "preview": "Сводка заявки",
    "copy": "Скопировать сводку",
    "copied": "Сводка скопирована.",
    "manual": "Выделите текст и скопируйте его.",
    "note": "Здесь можно проверить детали переезда. Точные адреса, бюджет и заметки остаются в форме."
  }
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
    <div className="message-actions"><button type="button" className="button button-secondary" onClick={copy}><Icon name="copy" width="19" height="19" />{t.copy}</button>
      <span role="status">{status && t[status]}</span></div>
  </>;
}
export default function MoverMessage({ form, locale }: { form: FormState; locale: Locale }) {
  const [language, setLanguage] = useState<Locale>(locale);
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
