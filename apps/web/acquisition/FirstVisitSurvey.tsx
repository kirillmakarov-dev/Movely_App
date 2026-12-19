"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Locale } from "../src/lib/locale";
import Icon from "../src/components/Icon";
import { answers, campaignCode, referralSource } from "./channels";

const copy = {
  ru: { title: "Как вы узнали о Movely?", invite: "Ответить", skip: "Пропустить", heading: "Где вы впервые услышали о Movely?", entry: "Откуда вы открыли сайт сегодня?", choose: "Не указывать", resume: "Вернуться к опросу", send: "Отправить", sending: "Отправляем…", thanks: "Спасибо за ответ!", error: "Ответ не отправлен. Попробуйте ещё раз.", note: "Можно ответить на один или оба вопроса. Имя и телефон не нужны.", privacy: "О данных", labels: ["Facebook", "Instagram", "WhatsApp", "Telegram", "Поиск", "От знакомых", "Прямая ссылка или закладка", "Другое"] },
  en: { title: "How did you hear about Movely?", invite: "Answer", skip: "Skip", heading: "Where did you first hear about Movely?", entry: "How did you open the site today?", choose: "Leave unanswered", resume: "Return to the survey", send: "Send answers", sending: "Sending…", thanks: "Thanks for your feedback!", error: "Your answers could not be sent. Please try again.", note: "Answer either or both questions. No name or phone number needed.", privacy: "About your data", labels: ["Facebook", "Instagram", "WhatsApp", "Telegram", "Search", "Word of mouth", "Direct link or bookmark", "Other"] },
  he: { title: "איך שמעתם על Movely?", invite: "למענה", skip: "דילוג", heading: "איפה שמעתם לראשונה על Movely?", entry: "איך הגעתם לאתר היום?", choose: "ללא תשובה", resume: "חזרה לשאלון", send: "שליחת תשובות", sending: "שולחים…", thanks: "תודה על המענה!", error: "לא הצלחנו לשלוח את התשובות. אפשר לנסות שוב.", note: "אפשר לענות על שאלה אחת או על שתיהן, בלי שם או מספר טלפון.", privacy: "על הנתונים", labels: ["פייסבוק", "אינסטגרם", "וואטסאפ", "טלגרם", "חיפוש", "המלצה ממכרים", "קישור ישיר או סימנייה", "אחר"] },
};

function cookie(name: string) {
  return document.cookie.split("; ").find(part => part.startsWith(name + "="))?.slice(name.length + 1);
}
function remember(name: string, value: string, seconds: number) {
  document.cookie = name + "=" + value + "; Path=/; SameSite=Lax; Max-Age=" + seconds + (location.protocol === "https:" ? "; Secure" : "");
}
type Visit = { id: string; campaign: string; referrer: string };
async function record(data: Visit & { event: "link" | "survey"; discovery?: string; entry?: string }) {
  const reply = await fetch("/api/acquisition", {
    method: "POST", body: JSON.stringify(data), headers: { "Content-Type": "application/json" },
    credentials: "same-origin", referrerPolicy: "no-referrer", keepalive: true,
  });
  return reply.status === 204;
}

function readVisit(): Visit | null {
  const [id, campaign, referrer] = (cookie("mv_invite") || "").split(".");
  return id && campaign && referrer ? { id, campaign, referrer } : null;
}

// Shared across Strict Mode remounts. Reloads retry a tagged landing with its original receipt.
const pending = new Map<string, Promise<boolean>>();
function recordLanding(url: URL, visit: Visit) {
  if (visit.campaign === "unassigned") return;
  const previous = history.state?.movelyLanding;
  const id = previous?.campaign === visit.campaign ? previous.id : crypto.randomUUID();
  history.replaceState({ ...history.state, movelyLanding: { id, campaign: visit.campaign } }, "", url);
  if (pending.has(id)) return;
  const work = record({ ...visit, id, event: "link" }).then(ok => {
    const current = new URL(location.href);
    if (ok && history.state?.movelyLanding?.id === id && current.searchParams.get("via") === visit.campaign) {
      current.searchParams.delete("via");
      const state = { ...history.state };
      delete state.movelyLanding;
      history.replaceState(state, "", current);
    }
    return ok;
  }).catch(() => false).finally(() => pending.delete(id));
  pending.set(id, work);
}

export type InvitationMode = "hidden" | "invite" | "later";
export default function FirstVisitSurvey({ locale, invitation }: { locale: Locale; invitation: InvitationMode }) {
  const t = copy[locale];
  const [mode, setMode] = useState<InvitationMode | "form" | "thanks">(invitation);
  const [selection, setSelection] = useState({ discovery: "", entry: "" });
  const hasAnswer = !!(selection.discovery || selection.entry);
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const visit = useRef<Visit | null>(null);
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const url = new URL(location.href);
    const current = { id: crypto.randomUUID(), campaign: campaignCode(url.searchParams.get("via")), referrer: referralSource(document.referrer, url.origin) };
    recordLanding(url, current);
    const previous = readVisit();
    if (cookie("mv_invited") === "later" && !previous) {
      visit.current = current;
      return;
    }
    if (cookie("mv_invited") && !previous) return;
    visit.current = previous || current;
    if (!previous) {
      remember("mv_invited", "1", 31536000);
      remember("mv_invite", [current.id, current.campaign, current.referrer].join("."), 1800);
    }
  }, []);
  useEffect(() => { if (mode === "form") first.current?.focus(); }, [mode]);
  const finish = (next: "later" | "thanks") => {
    remember("mv_invited", next === "later" ? "later" : "1", 31536000);
    setStatus("idle");
    remember("mv_invite", "", 0);
    setMode(next);
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!visit.current || status === "sending" || !hasAnswer) return;
    setStatus("sending");
    try {
      if (await record({ ...visit.current, event: "survey", ...selection })) {
        finish("thanks");
        return;
      }
    } catch { /* The form stays editable for a retry. */ }
    setStatus("error");
  }
  if (mode === "hidden") return null;
  if (mode === "later") return <div className="site-container survey-return">
    <button type="button" className="survey-dismiss" onClick={() => setMode("form")}>
      <Icon name="resume" width="18" height="18" />{t.resume}
    </button>
  </div>;
  return <aside className="first-visit" aria-label={t.title}>
    <div className="site-container first-visit-inner">
      {mode === "thanks" ? <span role="status">{t.thanks}</span> : mode === "invite" ? <>
        <span>{t.title}</span>
        <button type="button" className="survey-action" onClick={() => setMode("form")}><Icon name="edit" width="18" height="18" />{t.invite}</button>
        <button type="button" className="survey-dismiss" onClick={() => finish("later")}><Icon name="skip" width="18" height="18" />{t.skip}</button>
      </> : <form onSubmit={submit} className="survey-form">
        <div className="survey-fields">{(["discovery", "entry"] as const).map((name, index) => <label key={name}>{index === 0 ? t.heading : t.entry}
          <select name={name} ref={index === 0 ? first : undefined} value={selection[name]} disabled={status === "sending"}
            onChange={event => { setSelection({ ...selection, [name]: event.target.value }); setStatus("idle"); }}>
            <option value="">{t.choose}</option>
            {answers.map((answer, idx) => <option key={answer} value={answer}>{t.labels[idx]}</option>)}
          </select>
        </label>)}</div>
        <div className="survey-caption">{t.note} <a href={(locale === "he" ? "" : "/" + locale) + "/privacy#referrals"}>{t.privacy}</a></div>
        {status === "error" && <p role="alert">{t.error}</p>}
        <div className="survey-actions">
          <button type="submit" className="survey-action" disabled={!hasAnswer || status === "sending"}>
            <Icon name="send" width="18" height="18" />{status === "sending" ? t.sending : t.send}
          </button>
          <button type="button" className="survey-dismiss" disabled={status === "sending"} onClick={() => finish("later")}>
            <Icon name="skip" width="18" height="18" />{t.skip}
          </button>
        </div>
      </form>}
    </div>
  </aside>;
}
