"use client";

import { useEffect, useRef, useState } from "react";
import { signInWithFacebook, signInWithGoogle, MovelyApiError, type CurrentUser } from "@/lib/movely-api";
import FacebookSignInButton from "./FacebookSignInButton";
import PolicyConsentFields, { emptyPolicyChoice, policyPayload } from "./PolicyConsentFields";
import GoogleSignInButton from "./GoogleSignInButton";
import AuthServiceStatus, { useAuthCapabilities } from "./AuthServiceStatus";

export default function AccountSignIn({ disabled = false, onSignedIn, onBusyChange }: {
  disabled?: boolean; onSignedIn: (user: CurrentUser) => void; onBusyChange?: (busy: boolean) => void;
}) {
  const { capabilities, failed, unavailable, retry } = useAuthCapabilities();
  const [register, setRegister] = useState(true);
  const [choice, setChoice] = useState(emptyPolicyChoice);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const active = useRef(true);
  const registering = register && capabilities?.policyAcceptanceAvailable === true;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);

  async function signIn(credential: string, provider: "google" | "facebook") {
    if (inFlight.current || disabled || (registering && (!choice.adultConfirmed || !choice.acceptTerms))) return;
    inFlight.current = true; setBusy(true); setError(""); onBusyChange?.(true);
    try {
      const login = provider === "facebook" ? signInWithFacebook : signInWithGoogle;
      const user = await login(credential, registering ? policyPayload(choice) : undefined);
      if (active.current) onSignedIn(user);
    } catch (cause) {
      if (!active.current) return;
      if (cause instanceof MovelyApiError && cause.errorCode === "POLICY_ACCEPTANCE_REQUIRED") {
        setRegister(true);
        setError(capabilities?.policyAcceptanceAvailable ? provider === "google"
          ? "ליצירת חשבון חדש, קראו את הסעיפים ואשרו אותם. לאחר מכן בחרו שוב את חשבון Google שלכם."
          : "ליצירת חשבון חדש, אשרו את שני הסעיפים ובחרו שוב בכניסה עם Facebook."
          : "הרשמה חדשה עדיין אינה זמינה. אפשר להתחבר רק לחשבון שכבר קיים.");
      } else if (cause instanceof MovelyApiError && cause.errorCode === "LEGAL_NOT_READY") {
        setError("הרשמה חדשה או עדכון תנאים עדיין אינם זמינים. לחשבון קיים בחרו ״כבר יש לי חשבון״; הכניסה עצמה אינה מאשרת תנאים חדשים.");
      } else setError(cause instanceof MovelyApiError ? cause.message : "לא הצלחנו להתחבר. בדקו את החיבור ונסו שוב; פרטי הטיוטה נשארו בטופס.");
    } finally {
      inFlight.current = false;
      if (active.current) { setBusy(false); onBusyChange?.(false); }
    }
  }

  if (unavailable) return <AuthServiceStatus message="פתיחת חשבונות לציבור עדיין אינה זמינה. אפשר לעיין באתר ולהכין טיוטה לפני פתיחת השירות." retry={retry} />;
  if (failed) return <AuthServiceStatus message="לא הצלחנו להתחבר לשירות החשבון. אפשר להמשיך לערוך את הטיוטה ולנסות שוב." retry={retry} />;
  if (!capabilities) return <p role="status" className="text-base leading-7">בודקים את אפשרויות הכניסה…</p>;
  const google = capabilities.googleSignInAvailable && capabilities.googleClientId;
  const facebook = capabilities.facebookSignInAvailable && capabilities.facebookAppId && capabilities.facebookGraphVersion;
  if (!google && !facebook) return <AuthServiceStatus
    message={capabilities.policyAcceptanceAvailable ? "הכניסה לחשבון עדיין אינה זמינה. אפשר להמשיך להכין טיוטה; בטופס הבקשה ניתן לבחור לשמור אותה בכרטיסייה." : "פתיחת חשבונות לציבור עדיין אינה זמינה. אפשר לעיין באתר ולהכין טיוטה לפני פתיחת השירות."} retry={retry} />;
  const ready = !registering || (choice.adultConfirmed && choice.acceptTerms);
  return <div className="space-y-4" aria-busy={busy}>
    <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="כניסה או הרשמה">
      <button type="button" aria-pressed={registering} disabled={busy || disabled || !capabilities.policyAcceptanceAvailable} className={`button ${registering ? "button-primary" : "button-secondary"}`} onClick={() => { setRegister(true); setError(""); }}>יצירת חשבון</button>
      <button type="button" aria-pressed={!registering} disabled={busy || disabled} className={`button ${!registering ? "button-primary" : "button-secondary"}`} onClick={() => { setRegister(false); setError(""); }}>כבר יש לי חשבון</button>
    </div>
    <p className="text-base leading-7">{facebook ? "בחרו את שיטת הכניסה שבה נרשמתם. חשבונות Google ו-Facebook נשארים נפרדים." : "בחרו את חשבון Google שלכם. אין צורך להזין כאן את סיסמת Google."}</p>
    {facebook && !registering && <a className="inline-link" href="https://www.facebook.com/login/identify" target="_blank" rel="noopener noreferrer">שחזור גישה ל-Facebook</a>}
    {!capabilities.policyAcceptanceAvailable && <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-base leading-7">הרשמה ואישור תנאים חדשים עדיין אינם זמינים. בעלי חשבון קיים יכולים להתחבר; הכניסה אינה מאשרת את הנוסח החדש.</p>}
    {registering && <PolicyConsentFields value={choice} onChange={setChoice} disabled={busy || disabled} />}
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-base leading-7 text-red-900">{error}</p>}
    {busy ? <p role="status" className="text-base leading-7">מתחברים…</p> : ready && !disabled
      ? <div className="space-y-4" key={registering ? "register" : "login"}>
          {google && <GoogleSignInButton clientId={google} onCredential={token => { void signIn(token, "google"); }} />}
          {facebook && capabilities.facebookAppId && <FacebookSignInButton appId={capabilities.facebookAppId}
            version={facebook} onCredential={token => { void signIn(token, "facebook"); }} />}
        </div>
      : !ready && <p className="text-base leading-7 text-slate-600">{facebook
        ? "אפשרויות הכניסה יופיעו לאחר אישור שני הסעיפים."
        : "להרשמה חדשה, קראו ואשרו את שני הסעיפים. לאחר מכן תופיע אפשרות הכניסה עם Google."}</p>}
    {google && !facebook && <p className="text-sm leading-6 text-slate-600">אם סגרתם את חלון Google, אפשר לבחור שוב בכפתור הכניסה.</p>}
  </div>;
}
