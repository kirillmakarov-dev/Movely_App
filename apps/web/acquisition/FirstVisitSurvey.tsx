"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Locale } from "../src/lib/locale";
import { answers, campaignCode, referralSource } from "./channels";

const copy = {
  ru: { title: "Как вы узнали о Movely?", invite: "Ответить", skip: "Пропустить", heading: "Где вы впервые услышали о Movely?", entry: "Откуда вы открыли сайт сегодня?", choose: "Выберите вариант", send: "Отправить", sending: "Отправляем…", thanks: "Спасибо за ответ!", error: "Ответ не отправлен. Попробуйте ещё раз.", note: "Два необязательных вопроса без имени и телефона.", privacy: "О данных", labels: ["Facebook", "Instagram", "WhatsApp", "Telegram", "Поиск", "От знакомых", "Прямая ссылка или закладка", "Другое"] },
  en: { title: "How did you hear about Movely?", invite: "Answer", skip: "Skip", heading: "Where did you first hear about Movely?", entry: "How did you open the site today?", choose: "Select an option", send: "Send answers", sending: "Sending…", thanks: "Thanks for your feedback!", error: "Your answers could not be sent. Please try again.", note: "Two optional questions. No name or phone number needed.", privacy: "About your data", labels: ["Facebook", "Instagram", "WhatsApp", "Telegram", "Search", "Word of mouth", "Direct link or bookmark", "Other"] },
  he: { title: "איך שמעתם על Movely?", invite: "למענה", skip: "דילוג", heading: "איפה שמעתם לראשונה על Movely?", entry: "איך הגעתם לאתר היום?", choose: "בחרו אפשרות", send: "שליחת תשובות", sending: "שולחים…", thanks: "תודה על המענה!", error: "לא הצלחנו לשלוח את התשובות. אפשר לנסות שוב.", note: "שתי שאלות לבחירתכם, בלי שם או מספר טלפון.", privacy: "על הנתונים", labels: ["פייסבוק", "אינסטגרם", "וואטסאפ", "טלגרם", "חיפוש", "המלצה ממכרים", "קישור ישיר או סימנייה", "אחר"] },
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

export default function FirstVisitSurvey({ locale, showInvitation }: { locale: Locale; showInvitation: boolean }) {
  const t = copy[locale];
  const [mode, setMode] = useState<"hidden" | "invite" | "form" | "thanks">(showInvitation ? "invite" : "hidden");
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const visit = useRef<Visit | null>(null);
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const url = new URL(location.href);
    const current = { id: crypto.randomUUID(), campaign: campaignCode(url.searchParams.get("via")), referrer: referralSource(document.referrer, url.origin) };
    recordLanding(url, current);
    const previous = readVisit();
    if (cookie("mv_invited") && !previous) return;
    visit.current = previous || current;
    if (!previous) {
      remember("mv_invited", "1", 31536000);
      remember("mv_invite", [current.id, current.campaign, current.referrer].join("."), 1800);
    }
  }, []);
  useEffect(() => { if (mode === "form") first.current?.focus(); }, [mode]);
  const finish = (next: "hidden" | "thanks") => {
    remember("mv_invited", "1", 31536000);
    remember("mv_invite", "", 0);
    setMode(next);
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!visit.current || status === "sending") return;
    const fields = new FormData(event.currentTarget);
    setStatus("sending");
    try {
      if (await record({ ...visit.current, event: "survey", discovery: String(fields.get("discovery")), entry: String(fields.get("entry")) })) {
        finish("thanks");
        return;
      }
    } catch { /* The form stays editable for a retry. */ }
    setStatus("error");
  }
  if (mode === "hidden") return null;
  return <aside className="first-visit" aria-label={t.title}>
    <div className="site-container first-visit-inner">
      {mode === "thanks" ? <span role="status">{t.thanks}</span> : mode === "invite" ? <>
        <span>{t.title}</span>
        <button type="button" className="survey-action" onClick={() => setMode("form")}>{t.invite}</button>
        <button type="button" className="survey-dismiss" onClick={() => finish("hidden")}>{t.skip}</button>
      </> : <form onSubmit={submit} className="survey-form">
        <div className="survey-fields">{(["discovery", "entry"] as const).map((name, index) => <label key={name}>{index === 0 ? t.heading : t.entry}
          <select name={name} ref={index === 0 ? first : undefined} required defaultValue="">
            <option value="" disabled>{t.choose}</option>
            {answers.map((answer, idx) => <option key={answer} value={answer}>{t.labels[idx]}</option>)}
          </select>
        </label>)}</div>
        <div className="survey-caption">{t.note} <a href={(locale === "he" ? "" : "/" + locale) + "/privacy#referrals"}>{t.privacy}</a></div>
        {status === "error" && <p role="alert">{t.error}</p>}
        <div className="survey-actions"><button type="submit" className="survey-action" disabled={status === "sending"}>{status === "sending" ? t.sending : t.send}</button>
        <button type="button" className="survey-dismiss" disabled={status === "sending"} onClick={() => finish("hidden")}>{t.skip}</button></div>
      </form>}
    </div>
  </aside>;
}
