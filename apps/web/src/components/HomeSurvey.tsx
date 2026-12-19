"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "@/lib/locale";
import FirstVisitSurvey, { type InvitationMode } from "../../acquisition/FirstVisitSurvey";

// Keep the initial server decision without making the localized pages async.
const Invitation = createContext({ locale: "he" as Locale, invitation: "hidden" as InvitationMode });

export function HomeSurveyProvider({ locale, invitation, children }: {
  locale: Locale; invitation: InvitationMode; children: ReactNode;
}) {
  return <Invitation.Provider value={{ locale, invitation }}>{children}</Invitation.Provider>;
}

export function HomeSurvey() {
  return <FirstVisitSurvey {...useContext(Invitation)} />;
}
