"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "@/lib/locale";
import FirstVisitSurvey from "../../acquisition/FirstVisitSurvey";

// Keep the initial server decision without making the localized pages async.
const Invitation = createContext({ locale: "he" as Locale, showInvitation: false });

export function HomeSurveyProvider({ locale, showInvitation, children }: {
  locale: Locale; showInvitation: boolean; children: ReactNode;
}) {
  return <Invitation.Provider value={{ locale, showInvitation }}>{children}</Invitation.Provider>;
}

export function HomeSurvey() {
  return <FirstVisitSurvey {...useContext(Invitation)} />;
}
