"use client";

import { useEffect, useRef, useState } from "react";
import { loadFacebook, type FacebookSdk } from "@/lib/facebook-identity";

export default function FacebookSignInButton({ appId, version, onCredential }: {
  appId: string; version: string; onCredential: (credential: string) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "loading" | "ready" | "waiting" | "cancelled" | "error">("idle");
  const sdk = useRef<FacebookSdk | null>(null);
  const attempt = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    attempt.current++;
    window.clearTimeout(timer.current);
  }, []);

  function start() {
    const current = ++attempt.current;
    if (!sdk.current) {
      setPhase("loading");
      void loadFacebook(appId, version).then(client => {
        if (attempt.current !== current) return;
        sdk.current = client;
        setPhase("ready");
      }).catch(() => { if (attempt.current === current) setPhase("error"); });
      return;
    }

    // FB.login must run synchronously inside the user's click to open the popup.
    setPhase("waiting");
    function complete(credential?: string) {
      if (attempt.current !== current) return;
      attempt.current++;
      window.clearTimeout(timer.current);
      if (credential) onCredential(credential);
      else setPhase("cancelled");
    }
    timer.current = window.setTimeout(() => complete(), 90000);
    try {
      sdk.current.login(response => complete(response?.status === "connected" ? response.authResponse?.accessToken : undefined),
        { scope: "public_profile" });
    } catch { complete(); }
  }

  return <div className="space-y-2">
    <button className="button facebook-button" type="button" disabled={phase === "loading" || phase === "waiting"} onClick={start}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M14.2 22v-9h3.1l.5-3.5h-3.6V7.3c0-1 .3-1.8 1.8-1.8h2V2.3a24 24 0 0 0-3-.2c-3 0-4.9 1.8-4.9 5v2.4H7V13h3.1v9z" />
      </svg>
      {phase === "loading" ? "טוענים את Facebook…" : phase === "waiting" ? "ממתינים לאישור ב-Facebook…" :
        phase === "ready" || phase === "cancelled" ? "המשך עם Facebook" : "בחירת Facebook לכניסה"}
    </button>
    <p className="text-sm leading-6 text-slate-600" role="status">
      {phase === "error" ? "לא הצלחנו לטעון את Facebook. נסו שוב." :
        phase === "cancelled" ? "הכניסה לא הושלמה. אפשר לנסות שוב." :
        phase === "ready" ? "בחרו בהמשך כדי לאשר את הכניסה בחלון של Facebook." :
        "בחירה באפשרות זו תטען את Facebook. לצורך הכניסה נקבל שם ומזהה חשבון בלבד. אין גישה לפרסום בשמכם."}
    </p>
  </div>;
}
