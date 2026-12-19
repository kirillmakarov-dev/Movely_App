"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "@/components/SafeLink";
import Icon from "@/components/Icon";
import DraftFileActions, { useDraftPicker } from "@/components/DraftFileActions";
import type { Locality } from "@/lib/movely-api";
import { parseProfileFile, profileFile } from "./profile-file";
import { getAuthCapabilities, getCurrentUser, MovelyApiError, type AuthCapabilities, type CurrentUser } from "@/lib/movely-api";
import { boundedBusinessRequest, getMyBusiness, saveBusiness, type BusinessProfile as Profile } from "@/lib/business-api";
import { BusinessError, BusinessSummary, denied, uncertain, useBusinessResource } from "./business-ui";
import ServiceAreas from "./ServiceAreas";

export default function BusinessProfile() {
  const load = useCallback(async (signal: AbortSignal) => {
    const [user, capabilities] = await Promise.all([getCurrentUser(signal), getAuthCapabilities(signal)]);
    const profile = user && ["Customer", "Mover"].includes(user.role) ? await getMyBusiness(signal) : null;
    return { user, capabilities, profile };
  }, []);
  const state = useBusinessResource(load, "my-business");
  if (state.kind === "loading") return <p role="status">טוענים את הפרופיל העסקי…</p>;
  if (state.kind === "error") {
    if (state.error instanceof MovelyApiError && state.error.status === 404 && state.error.errorCode === "HTTP_ERROR") {
      return <section className="max-w-2xl rounded-xl bg-white p-5">
        <h2 className="text-xl font-bold">אזור המובילים אינו זמין כרגע</h2>
        <p className="mt-3 leading-7">כשההרשמה תיפתח, תוכלו לאמת טלפון ולהגיש את פרטי העסק, הנציג ואזורי השירות לבדיקה. רק לאחר אישור העסק ותשלום על בקשה מסוימת תוכלו לפנות ללקוח.</p>
        <button type="button" className="button button-secondary mt-4" onClick={state.retry}><Icon name="reload" width="19" height="19" />בדיקת זמינות מחדש</button>
      </section>;
    }
    return <BusinessError error={state.error} retry={state.retry} />;
  }
  if (!state.data.user) return <section className="rounded-xl bg-white p-5"><h2 className="text-xl font-bold">התחברו כדי ליצור או לנהל פרופיל עסקי</h2><Link href="/auth" className="button button-primary mt-4">כניסה לחשבון</Link></section>;
  if (state.data.user.role === "Admin") return <section className="rounded-xl bg-white p-5"><p>חשבון ניהול מיועד לבדיקת עסקים ואינו יכול להגיש פרופיל עסקי.</p><Link href="/admin/businesses" className="button button-secondary mt-4">בדיקת עסקים</Link></section>;
  return <ProfileForm key={state.data.user.id} initialUser={state.data.user} initialCapabilities={state.data.capabilities} initialProfile={state.data.profile} />;
}
function fields(profile: Profile | null) { return { name: profile?.name ?? "", registrationNumber: profile?.registrationNumber ?? "", registeredAddress: profile?.registeredAddress ?? "", representativeName: profile?.representativeName ?? "" }; }
function loadAccount(signal: AbortSignal) { return boundedBusinessRequest((inner) => Promise.all([getCurrentUser(inner), getAuthCapabilities(inner)]), signal); }
function ProfileForm({ initialUser, initialCapabilities, initialProfile }: { initialUser: CurrentUser; initialCapabilities: AuthCapabilities; initialProfile: Profile | null }) {
  const [user, setUser] = useState(initialUser); const [capabilities, setCapabilities] = useState(initialCapabilities);
  const [profile, setProfile] = useState(initialProfile); const [draft, setDraft] = useState(fields(initialProfile));
  const [areas, setAreas] = useState(initialProfile?.serviceAreas ?? []);
  const [catalog, setCatalog] = useState<Locality[]>([]);
  const dirty = profileFile(draft, areas) !== profileFile(fields(profile), profile?.serviceAreas ?? []);
  const heading = useRef<HTMLLegendElement>(null);
  const picker = useDraftPicker();
  const clearSelection = picker.setSelected;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const [authorized, setAuthorized] = useState(false); const [reverify, setReverify] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState<unknown>(null); const [notice, setNotice] = useState("");
  const [blocked, setBlocked] = useState(false); const [latest, setLatest] = useState<Profile | null>(null); const [accessLost, setAccessLost] = useState(false);
  const [accountAttempt, setAccountAttempt] = useState(0); const [accountChecking, setAccountChecking] = useState(false); const [accountError, setAccountError] = useState<unknown>(null);
  const loseAccess = useCallback(() => { clearSelection(null); setAccessLost(true); setDraft(fields(null)); setProfile(null); setAreas([]); setLatest(null); setAuthorized(false); setReverify(false); }, [clearSelection]);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); }, []);
  async function run(job: (signal: AbortSignal) => Promise<void>) {
    if (pending.current) return;
    const controller = new AbortController(); pending.current = controller; setBusy(true); setError(null); setNotice("");
    try { await job(controller.signal); } catch (e) { if (!controller.signal.aborted) { setError(e); if (denied(e)) loseAccess(); } }
    finally { if (!controller.signal.aborted) { pending.current = null; setBusy(false); } }
  }
  const applyAccount = useCallback((fresh: CurrentUser | null, caps: AuthCapabilities, signal: AbortSignal) => {
    if (signal.aborted) return false;
    if (!fresh || fresh.id !== initialUser.id || !["Customer", "Mover"].includes(fresh.role)) { loseAccess(); return false; }
    setUser(fresh); setCapabilities(caps);
    return fresh.phoneVerified && fresh.hasCurrentPolicyAcceptance && caps.policyAcceptanceAvailable;
  }, [initialUser.id, loseAccess]);
  async function checkAccount(signal: AbortSignal) { const [fresh, caps] = await loadAccount(signal); return applyAccount(fresh, caps, signal); }
  useLayoutEffect(() => {
    let foreground = document.visibilityState === "visible" && document.hasFocus();
    const refresh = () => { if (document.visibilityState !== "visible" || foreground) return; foreground = true; setAccountChecking(true); setAccountAttempt((v) => v + 1); };
    const blur = () => { foreground = false; };
    const visibility = () => { if (document.visibilityState === "hidden") blur(); else refresh(); };
    const restored = (event: PageTransitionEvent) => { if (event.persisted) { blur(); refresh(); } };
    window.addEventListener("focus", refresh); window.addEventListener("blur", blur); window.addEventListener("pageshow", restored); document.addEventListener("visibilitychange", visibility);
    return () => { window.removeEventListener("focus", refresh); window.removeEventListener("blur", blur); window.removeEventListener("pageshow", restored); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  useEffect(() => {
    if (accountAttempt === 0) return;
    const controller = new AbortController();
    void loadAccount(controller.signal).then(([fresh, caps]) => { if (!controller.signal.aborted) { applyAccount(fresh, caps, controller.signal); setAccountError(null); setAccountChecking(false); } }).catch((e: unknown) => { if (!controller.signal.aborted) { setAccountError(e); setAccountChecking(false); if (denied(e)) loseAccess(); } });
    return () => controller.abort();
  }, [accountAttempt, applyAccount, loseAccess]);
  function adopt(value: Profile) { setProfile(value); setDraft(fields(value)); setAreas(value.serviceAreas); setAuthorized(false); setReverify(false); setBlocked(false); setLatest(null); setError(null); }
  function restore(raw: string) {
    const saved = parseProfileFile(raw, catalog);
    if (!saved || blocked || busy || accessLost || accountChecking || profile?.status === "Suspended") return "invalid" as const;
    if ((profile || dirty || authorized) && !window.confirm("פתיחת הטיוטה תחליף את הפרטים בעמוד. להמשיך?")) return "cancelled" as const;
    setDraft(saved.fields);
    setAreas(saved.areas);
    setAuthorized(false);
    setReverify(false);
    setError(null);
    setNotice("הטיוטה נפתחה. בדקו שוב את הפרטים ואשרו את ההצהרות לפני שליחה.");
    heading.current?.focus();
    return "restored" as const;
  }
  function submit() {
    if (blocked || profile?.status === "Suspended") return;
    void run(async (signal) => {
      if ([draft.name, draft.registeredAddress, draft.representativeName].some(value => value.trim().length < 2) ||
          !/^[0-9]{9}$/.test(draft.registrationNumber)) {
        setNotice("בדקו את השם, הכתובת, שם הנציג ומספר העסק בן 9 הספרות.");
        return;
      }
      if (!authorized || areas.length < 1 || areas.length > 20 || (profile?.status === "Verified" && !reverify)) { setNotice("בחרו אזורי שירות ואשרו שאתם מורשים לייצג את העסק. בשינוי עסק מאומת נדרש גם אישור לבדיקה חוזרת."); return; }
      if (!await checkAccount(signal)) { if (!signal.aborted) setNotice("השלימו את אימות הטלפון ואת אישור התנאים בחשבון לפני שליחה. הפרטים שהזנתם נשמרו כאן."); return; }
      const input = { ...draft, name: draft.name.trim(), registeredAddress: draft.registeredAddress.trim(), representativeName: draft.representativeName.trim(), serviceAreaCodes: areas.map((a) => a.code), authorizedRepresentative: authorized };
      try {
        const updated = await saveBusiness(profile ? { ...input, expectedRevisionId: profile.revisionId, acknowledgeReverification: reverify } : input, profile?.id, signal);
        if (signal.aborted) return;
        adopt(updated); setNotice("הפרופיל נשלח לבדיקה ידנית. הגישה לקטלוג תיפתח רק לאחר אישור העסק.");
      } catch (e) {
        if (signal.aborted) return;
        if (e instanceof MovelyApiError && e.errorCode === "PHONE_NOT_VERIFIED") setUser((v) => ({ ...v, phoneVerified: false }));
        if (e instanceof MovelyApiError && e.errorCode === "POLICY_ACCEPTANCE_REQUIRED") setUser((v) => ({ ...v, hasCurrentPolicyAcceptance: false }));
        if (uncertain(e)) { setBlocked(true); setNotice("לא ידוע אם השמירה הושלמה. בדקו את המצב בשרת לפני ניסיון נוסף; לא נשלח את הפרטים שוב באופן אוטומטי."); }
        else if (e instanceof MovelyApiError && (e.status === 409 || e.errorCode === "BUSINESS_SUSPENDED")) setBlocked(true);
        throw e;
      }
    });
  }
  function refresh() {
    void run(async (signal) => {
      if (!await checkAccount(signal)) return;
      const value = await getMyBusiness(signal); if (signal.aborted) return;
      if (value) { setLatest(value); setNotice("המצב העדכני מוצג להלן. בדקו אותו לפני החלפת תוכן הטופס שלכם."); }
      else if (!profile) { setBlocked(false); setNotice("לא נמצא פרופיל שמור. אפשר לבדוק את הטופס ולשלוח שוב."); }
      else { setNotice("הפרופיל אינו זמין. אין לשלוח את הטופס הקודם; טענו מחדש את העמוד."); }
    });
  }
  if (accessLost) return <section role="alert" className="rounded-xl bg-white p-5"><p>החיבור או הרשאות החשבון השתנו. התחברו מחדש וטענו את העמוד כדי להמשיך בחשבון המתאים.</p><Link href="/auth" className="button button-primary mt-4">כניסה לחשבון</Link></section>;
  // The native file dialog can trigger a foreground account check. Keep its input mounted
  // while the private fields are removed. Only the same verified session can consume the selection.
  const pickerInput = !blocked && capabilities.policyAcceptanceAvailable && profile?.status !== "Suspended" ? picker.input : null;
  if (accountChecking) return <>{pickerInput}<p role="status">בודקים את החשבון לפני הצגת פרטי העסק…</p></>;
  if (accountError) return <BusinessError error={accountError} retry={() => { setAccountChecking(true); setAccountAttempt((v) => v + 1); }} />;
  if (!capabilities.policyAcceptanceAvailable) return <div className="max-w-3xl space-y-5">{profile ? <BusinessSummary profile={profile} /> : null}{error ? <BusinessError error={error} /> : null}<p role="status">שליחת פרופילים עסקיים עדיין אינה פתוחה. אפשר לבדוק שוב מאוחר יותר.</p><button type="button" className="button button-secondary" disabled={busy} onClick={() => void run(async (signal) => { await checkAccount(signal); })}>בדיקת זמינות מחדש</button></div>;
  return <>{pickerInput}<div className="max-w-3xl space-y-4">
    {profile ? <BusinessSummary profile={profile} /> : null}
    <div className="business-draft-actions">
      <details>
        <summary>איך בודקים את פרטי העסק?</summary>
        <p className="leading-7 text-slate-700">פרטי העסק והנציג משמשים לבדיקה ידנית של צוות האתר ואינם מוצגים בקטלוג הבקשות. אין צורך להעלות תעודות או מסמכים כאן. מספר העסק נבדק בטופס מבחינת המבנה בלבד; שליחת הטופס אינה אישור שהעסק אומת.</p>
        <p className="text-sm leading-6 text-slate-700">פרטי העסק משמשים לבדיקה ידנית של הבקשה. אפשר להשתמש בחשבון כלקוח בלי להגיש אותם. <Link href="/privacy#business-profile" target="_blank" rel="noopener" className="font-semibold underline">כיצד נשמרים פרטי העסק (בלשונית חדשה)</Link></p>
      </details>
      {pickerInput && <button type="button" className="draft-shortcut" disabled={busy || !!picker.selected}
        onClick={picker.choose}><Icon name="open" width="19" height="19" />המשך מקובץ טיוטה</button>}
    </div>
    {error ? <BusinessError error={error} /> : null}{notice ? <p role="status" className="rounded-xl border border-sky-200 bg-sky-50 p-4 leading-7">{notice}</p> : null}
    {blocked ? <button type="button" className="button button-secondary" disabled={busy} onClick={refresh}>בדיקת המצב העדכני</button> : null}
    {latest ? <section className="space-y-3 rounded-xl border-2 border-sky-700 p-4"><h2 className="text-xl font-bold">הגרסה העדכנית שנשמרה</h2><BusinessSummary profile={latest} /><p>טעינת הגרסה הזו תחליף את השינויים שטרם נשמרו בטופס.</p><button type="button" className="button button-primary" onClick={() => adopt(latest)}>החלפת הטופס בגרסה העדכנית</button></section> : null}
    {profile?.status === "Suspended" ? <p className="leading-7">לא ניתן לערוך עסק מושעה. הודעת צוות הבדיקה מופיעה למעלה. פתיחה מחדש דורשת בדיקה של צוות האתר.</p> : <>
      {(!user.phoneVerified || !user.hasCurrentPolicyAcceptance || !capabilities.policyAcceptanceAvailable) ? <section className="rounded-xl border border-amber-300 bg-amber-50 p-5"><h2 className="text-xl font-bold">השלמת פרטי החשבון לפני שליחה</h2><p className="mt-2 leading-7">יש לאמת טלפון ולאשר את התנאים המעודכנים. הטופס יישאר כאן בזמן שתעברו לחשבון בלשונית חדשה.</p><div className="mt-4 flex flex-wrap gap-3"><Link href="/auth" target="_blank" rel="noopener noreferrer" className="button button-primary">אימות ואישור בחשבון (לשונית חדשה)</Link><button type="button" className="button button-secondary" disabled={busy} onClick={() => void run(async (signal) => { if (await checkAccount(signal)) setNotice("החשבון מוכן לשליחת הפרטים. הטופס שלכם נשמר."); })}>בדיקת החשבון מחדש</button></div></section> : null}
      <form className="space-y-5 rounded-xl border border-slate-200 bg-white p-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <fieldset disabled={busy} className="space-y-5"><legend ref={heading} tabIndex={-1} className="mb-4 text-xl font-bold">{profile ? "עדכון פרטי העסק" : "יצירת פרופיל עסקי"}</legend>
          {([ ["name", "שם העסק", 120], ["registrationNumber", "מספר עוסק / ח.פ.", 9], ["registeredAddress", "כתובת העסק הרשומה", 300], ["representativeName", "שם הנציג המורשה", 120] ] as const).map(([field, label, max]) => <label key={field} className="field-label">{label}<input className="field-control" name={field} required minLength={field === "registrationNumber" ? 9 : 2} maxLength={field === "registrationNumber" ? 24 : max} inputMode={field === "registrationNumber" ? "numeric" : "text"} pattern={field === "registrationNumber" ? "[0-9]{9}" : undefined} dir={field === "registrationNumber" ? "ltr" : "auto"} value={draft[field]} onChange={(e) => {
            const value = field === "registrationNumber" ? e.target.value.replace(/[\s-]/g, "") : e.target.value;
            if (field === "registrationNumber" && !/^[0-9]{0,9}$/.test(value)) return;
            setDraft({ ...draft, [field]: value });
            setAuthorized(false); setReverify(false); setNotice("");
          }} />{field === "registrationNumber" ? <span className="text-sm font-normal">9 ספרות, כולל אפסים בתחילת המספר. אין להזין מספר נוסף של תעודת זהות.</span> : null}</label>)}
          <ServiceAreas value={areas} onChange={next => { setAreas(next); setAuthorized(false); setReverify(false); setNotice(""); }}
            disabled={busy} onCatalog={setCatalog} />
          <label className="flex min-h-11 items-start gap-3 leading-7"><input type="checkbox" className="mt-1.5 size-5 shrink-0" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} required />אני מורשה/ית לייצג את העסק ולאשר שהפרטים שנמסרו נכונים.</label>
          {profile?.status === "Verified" ? <div className="rounded-xl border border-amber-300 bg-amber-50 p-4"><p className="font-bold">שמירת שינויים תעביר את העסק לבדיקה חוזרת ותעצור את הגישה לקטלוג עד לאישור.</p><label className="mt-3 flex min-h-11 items-start gap-3 leading-7"><input type="checkbox" className="mt-1.5 size-5 shrink-0" checked={reverify} onChange={(e) => setReverify(e.target.checked)} required />אני מבין/ה ומאשר/ת את המעבר לבדיקה חוזרת.</label></div> : null}
          <button type="submit" className="button button-primary" disabled={busy || blocked || !user.phoneVerified || !user.hasCurrentPolicyAcceptance || !capabilities.policyAcceptanceAvailable}><Icon name="send" width="19" height="19" />{busy ? "בודקים ושומרים…" : profile?.status === "Rejected" ? "שליחה חוזרת לבדיקה" : "שליחת הפרופיל לבדיקה"}</button>
          {!blocked && <DraftFileActions name="business" picker={picker} canDownload={dirty} disabled={busy}
            serialize={() => profileFile(draft, areas)} restore={restore}
            description="הקובץ כולל פרטי עסק ונציג ואזורי שירות בלבד. שמרו אותו במכשיר פרטי, פתחו אותו כאן כשתחזרו ומחקו אותו כשאין בו צורך. הורדת טיוטה אינה שולחת את הפרופיל לבדיקה." />}
        </fieldset>
      </form>
    </>}
  </div></>;
}
