"use client";

import Icon from "@/components/Icon";
import Link from "@/components/SafeLink";
import PolicyConsentFields, { emptyPolicyChoice, policyPayload } from "@/components/PolicyConsentFields";
import { LEGAL_DRAFT_VERSION } from "@/lib/legal-content";
import { acceptPolicies } from "@/lib/movely-api";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { addSmallMoveItem, buildUpdatePayload, hydrateFromRequest, makeFormState } from "./request-form-model";
import { usePublishedRequestEdit } from "./usePublishedRequestEdit";
import PublishedEditReview, { PublishedEditStatus } from "./PublishedEditReview";
import { isEditableStatus, type PublishedEditContext } from "@/lib/published-request-api";
import { israelCalendarDate } from "@/lib/israel-calendar-date";
import { flowStepsForType } from "./request-flow-steps";
import { validateRequest, type RequestIssue } from "./request-validation";
import type { FormState } from "./request-flow-types";
import { clearLocalDraft, exportMoveDraft, importMoveDraft, readLocalDraft, saveLocalDraft } from "./local-draft";
import DraftFileActions from "@/components/DraftFileActions";
import MoverMessage from "@/components/MoverMessage";
import { UI_LOCALE } from "@/lib/locale";
import SiteHeader from "@/components/SiteHeader";
import AccountSignIn from "@/components/AccountSignIn";
import PhoneVerification from "@/components/PhoneVerification";
import LocalitySuggestions from "@/components/LocalitySuggestions";
import { budgetLabels, formatRequestStatus, formatRequestType } from "@/lib/presentation";
import {
  type CurrentUser,
  type MoveDateFlexibility,
  type MoveRequestResponse,
  type MoveRequestSummaryResponse,
  type MoveRequestType,
  type PreferredMoveTime,
  type SmallMoveItemCategory,
  MovelyApiError,
  createMoveRequest,
  getCurrentUser,
  getMoveRequest,
  getMyMoveRequests,
  logout,
  publishMoveRequest,
  updateMoveRequest,
} from "@/lib/movely-api";
import {
  APARTMENT_INVENTORY_OPTIONS,
  BUDGET_OPTIONS,
  BOX_TYPE_OPTIONS,
  DATE_FLEXIBILITY_OPTIONS,
  MOVE_TYPE_OPTIONS,
  PREFERRED_TIME_OPTIONS,
  QUICK_ITEMS,
  ROOM_OPTIONS,
  SMALL_MOVE_CATEGORIES,
  SPECIAL_ITEM_OPTIONS,
} from "./request-flow-data";

type BannerTone = "info" | "success" | "warning" | "error";

type Banner = {
  tone: BannerTone;
  title: string;
  message: string;
};

type PublishState = {
  moveRequest: MoveRequestResponse;
  potentialDuplicateExists: boolean;
} | null;

const dateFormatter = new Intl.DateTimeFormat("he-IL", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function emptyString(value: string | null | undefined) {
  return value?.trim() ?? "";
}

function routeLabel(from?: string | null, to?: string | null) {
  return <span className="trip-route">
    <bdi>{emptyString(from) || "איסוף"}</bdi>
    <Icon name="arrow" width="18" height="18" />
    <bdi>{emptyString(to) || "יעד"}</bdi>
  </span>;
}

function preferredTimeLabel(value: PreferredMoveTime | null | undefined) {
  if (!value) return "";
  return PREFERRED_TIME_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function dateFlexibilityLabel(value: MoveDateFlexibility | null | undefined) {
  if (!value) return "";
  return DATE_FLEXIBILITY_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function normalizeApiError(error: unknown) {
  if (error instanceof MovelyApiError) {
    return {
      tone: "error" as const,
      title: ["POLICY_ACCEPTANCE_REQUIRED", "POLICY_VERSION_CHANGED", "CONTACT_SHARING_REQUIRED", "RECIPIENT_LIMIT_CHANGED", "LEGAL_NOT_READY"].includes(error.errorCode) ? "נדרש אישור לפני המשך" : `${"הבקשה נכשלה"} (${error.errorCode})`,
      message: error.message,
    };
  }

  return {
    tone: "error" as const,
    title: "הבקשה נכשלה",
    message: "לא הצלחנו להשלים את הפעולה. בדקו את החיבור ונסו שוב.",
  };
}

function stepCountForType(requestType: MoveRequestType | null) {
  return flowStepsForType(requestType).length;
}

function inferStepIndex(request: MoveRequestResponse) {
  const version = request.currentVersion;
  if (!version) {
    return 0;
  }

  if (request.status === "Active" || request.status === "Published") {
    return stepCountForType(request.requestType) - 1;
  }

  const steps = flowStepsForType(request.requestType);
  const issues = validateRequest(hydrateFromRequest(request), true);
  const firstMissing = steps.findIndex(step => issues.some(issue => issue.step === step.key));
  return firstMissing < 0 ? 4 : firstMissing;
}

function LoadingState() {
  return (
    <div className="rounded-[28px] border border-white/60 bg-white/80 p-6 shadow-[0_18px_60px_rgba(30,58,138,0.08)] backdrop-blur-xl">
      <div className="space-y-3">
        <div className="h-4 w-28 animate-pulse rounded-full bg-slate-200" />
        <div className="h-10 w-3/4 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-5 w-full max-w-3xl animate-pulse rounded-full bg-slate-200" />
        <div className="h-5 w-5/6 animate-pulse rounded-full bg-slate-200" />
      </div>
    </div>
  );
}

function withUiTimeout<T>(promise: Promise<T>, timeoutMs = 2500) {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => reject(new Error("שירות החשבון איטי מהצפוי.")), timeoutMs);
    }),
  ]);
}

export default function CustomerRequestFlow({
  mode = "draft",
  initialRequestType = null,
  initialRequestId = null,
}: {
  mode?: "draft" | "published-edit";
  initialRequestType?: MoveRequestType | null;
  initialRequestId?: string | null;
}) {
  const publishedMode = mode === "published-edit";
  const localityListId = useId();
  const isResumeIdValid = initialRequestId === null || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(initialRequestId);
  const [resumeAttempt, setResumeAttempt] = useState(0);
  const [resumeState, setResumeState] = useState<{
    requestId: string;
    status: "loading" | "ready" | "login" | "invalid" | "unavailable" | "closed" | "failed";
  } | null>(null);
  const [policyChoice, setPolicyChoice] = useState(emptyPolicyChoice);
  const [sharingChoice, setSharingChoice] = useState<{ requestId: string; maxRecipients: number } | null>(null);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [drafts, setDrafts] = useState<MoveRequestSummaryResponse[]>([]);
  const [activeRequest, setActiveRequest] = useState<MoveRequestResponse | null>(null);
  const [form, setForm] = useState<FormState>(() => ({
    ...makeFormState(),
    requestType: initialRequestType,
  }));
  const [requestedStepIndex, setStepIndex] = useState(initialRequestType ? 1 : 0);
  const [rememberDraft, setRememberDraft] = useState(false);
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const draftPanel = useRef<HTMLHeadingElement>(null);
  const [savedMessage, setSavedMessage] = useState(false);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const stepNavigation = useRef<HTMLDetailsElement>(null);
  const previousStep = useRef(requestedStepIndex);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [statusText, setStatusText] = useState("מוכנים להתחיל.");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [validationMode, setValidationMode] = useState<"draft" | "complete" | null>(null);
  const handledFocusRequest = useRef<object | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ field: string } | null>(null);
  const [publishState, setPublishState] = useState<PublishState>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  const applyPublishedContext = useCallback((context: PublishedEditContext | null, replaceForm: boolean) => {
    setUser(context?.user ?? null); setActiveRequest(context?.request ?? null); setIsBootstrapping(false);
    if (replaceForm) { setForm(context ? hydrateFromRequest(context.request) : makeFormState()); setValidationMode(null); setFocusRequest(null); setStepIndex(0); }
  }, []);
  const publishedEdit = usePublishedRequestEdit(publishedMode, initialRequestId, form, applyPublishedContext);
  const workflowBusy = busyAction !== null || isBootstrapping || (publishedMode && publishedEdit.busy);
  const editLocked = publishedMode && Boolean((publishedEdit.pending ?? publishedEdit.context) && !isEditableStatus((publishedEdit.pending ?? publishedEdit.context)!.request.status));
  const steps = useMemo(() => {
    const all = flowStepsForType(form.requestType);
    return publishedMode ? all.filter((step) => step.key !== "account" && step.key !== "publish").map((step) => step.key === "review" ? { ...step, title: "בדיקה ושמירת שינויים", description: "עברו על כל הפרטים וההבדלים לפני שמירת גרסה חדשה." } : step) : all;
  }, [form.requestType, publishedMode]);
  const stepIndex = Math.min(requestedStepIndex, steps.length - 1);
  const accountStepIndex = publishedMode ? -1 : Math.max(0, steps.findIndex((step) => step.key === "account"));
  const publishStepIndex = publishedMode ? -1 : Math.max(0, steps.findIndex((step) => step.key === "publish"));
  const currentStep = steps[stepIndex] ?? steps[0];
  const extraSelectionCount = [form.furnitureDisassembly, form.furnitureAssembly, form.packingAssistance, form.packingMaterials].filter(Boolean).length + form.specialItems.length;

  const requiredIssues = useMemo(() => validateRequest(form, true), [form]);
  const fieldIssues = validationMode === "complete" || currentStep.key === "review"
    ? requiredIssues : validationMode ? validateRequest(form, false) : [];
  const incomplete = (key: string) => requiredIssues.some(issue => issue.step === key);
  const unsaved = activeRequest
    ? JSON.stringify(buildUpdatePayload(form, activeRequest.currentVersion)) !==
      JSON.stringify(buildUpdatePayload(hydrateFromRequest(activeRequest), activeRequest.currentVersion))
    : JSON.stringify(form) !== JSON.stringify({ ...makeFormState(), requestType: initialRequestType });
  const canSkip = !!form.requestType && ["items", "contents", "route", "schedule"].includes(currentStep.key);


  function focusIssue(issue: RequestIssue) {
    setStepIndex(Math.max(0, steps.findIndex((step) => step.key === issue.step)));
    setFocusRequest({ field: issue.field });
  }

  function rejectInvalidFields(complete: boolean) {
    const issues = validateRequest(form, complete).sort((a, b) =>
      steps.findIndex((step) => step.key === a.step) - steps.findIndex((step) => step.key === b.step));
    setValidationMode((current) => complete || current === "complete" ? "complete" : "draft");
    if (!issues.length) return false;
    setBanner(null);
    focusIssue(issues[0]);
    return true;
  }

  function fieldProps(field: string, label?: string) {
    const invalid = fieldIssues.some((issue) => issue.field === field);
    return { id: `move-field-${field}`, "aria-label": label, "aria-invalid": invalid || undefined,
      "aria-describedby": invalid ? `move-error-${field}` : undefined };
  }

  function renderFieldError(field: string) {
    const issue = fieldIssues.find((issue) => issue.field === field);
    return issue ? <p id={`move-error-${field}`} className="mt-2 text-base font-medium leading-7 text-red-800">{issue.message}</p> : null;
  }

  useEffect(() => {
    if (previousStep.current !== stepIndex) {
      stepHeading.current?.focus();
      previousStep.current = stepIndex;
    }
  }, [stepIndex]);

  useEffect(() => {
    if (!focusRequest || busyAction || handledFocusRequest.current === focusRequest) return;
    const target = document.getElementById(`move-field-${focusRequest.field}`);
    if (!target) return;
    let ancestor = target.parentElement;
    while (ancestor) {
      if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
      ancestor = ancestor.parentElement;
    }
    handledFocusRequest.current = focusRequest;
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: "center", behavior: "instant" });
  }, [focusRequest, stepIndex, busyAction]);


  useEffect(() => {
    if (publishedMode || initialRequestId !== null || isBootstrapping || user || !rememberDraft || publishState) return;
    void Promise.resolve(saveLocalDraft(form, stepIndex)).then((saved) => setDraftSaveFailed(!saved));
  }, [form, stepIndex, rememberDraft, user, isBootstrapping, publishState, initialRequestId, publishedMode]);

  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (publishedMode) { if (publishedEdit.dirty && !publishedEdit.saved) { event.preventDefault(); event.returnValue = ""; } return; }
      if (unsaved && (user || !rememberDraft || draftSaveFailed)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [user, unsaved, rememberDraft, draftSaveFailed, publishedMode, publishedEdit.dirty, publishedEdit.saved]);

  useEffect(() => {
    if (publishedMode || initialRequestId !== null) return;
    const controller = new AbortController();
    async function bootstrap() {
      let authenticated = false;
      try {
        const currentUser = await withUiTimeout(getCurrentUser(controller.signal));
        if (controller.signal.aborted) return;
        authenticated = Boolean(currentUser);
        setUser(currentUser);
        if (currentUser) {
          void getMyMoveRequests(controller.signal).then((requests) => {
            if (!controller.signal.aborted) setDrafts(requests.filter(request => request.status === "Draft"));
          }).catch(() => { /* The form remains available if listing drafts fails. */ });
          setStatusText(
            currentUser.phoneVerified
              ? `מחוברים כ-${currentUser.firstName}.`
              : `מחוברים כ-${currentUser.firstName}. עדיין נדרש אימות טלפון.`,
          );
        }
      } catch {
        if (controller.signal.aborted) return;
        setStatusText("שירות החשבון אינו זמין כרגע. אפשר למלא את הפרטים ולבחור שמירה בכרטיסייה.");
      }
      if (controller.signal.aborted) return;
      if (authenticated) {
        clearLocalDraft();
      } else {
        const saved = readLocalDraft(Date.now(), initialRequestType);
        if (saved) {
          setForm(saved.form);
          setStepIndex(saved.step);
          setRememberDraft(true);
          setStatusText("הטיוטה שוחזרה מהכרטיסייה הזאת.");
        }
      }
      setIsBootstrapping(false);
    }
    void bootstrap();
    return () => controller.abort();
  }, [initialRequestType, initialRequestId, publishedMode]);

  useEffect(() => {
    if (publishedMode || initialRequestId === null || !isResumeIdValid) return;
    const requestId = initialRequestId;
    const controller = new AbortController();
    let stale = false;
    const timeout = window.setTimeout(() => {
      controller.abort();
      if (!stale) {
        setResumeState({ requestId, status: "failed" });
        setIsBootstrapping(false);
      }
    }, 10_000);
    async function resume() {
      try {
        const currentUser = await getCurrentUser(controller.signal);
        if (stale || controller.signal.aborted) return;
        if (!currentUser) {
          setResumeState({ requestId, status: "login" });
          return;
        }
        const request = await getMoveRequest(requestId, controller.signal);
        if (stale || controller.signal.aborted) return;
        if (request.id.toLowerCase() !== requestId.toLowerCase() || request.customerUserId !== currentUser.id) {
          setResumeState({ requestId, status: "unavailable" });
          return;
        }
        if (request.status !== "Draft") {
          setResumeState({ requestId, status: "closed" });
          return;
        }
        setUser(currentUser);
        setActiveRequest(request);
        setForm(hydrateFromRequest(request));
        setValidationMode(null);
        setFocusRequest(null);
        setStepIndex(inferStepIndex(request));
        setStatusText(`טיוטה ${request.id.slice(0, 8)} נטענה.`);
        setBanner({ tone: "info", title: "הטיוטה חודשה", message: "אפשר להמשיך כעת מהמצב שנשמר בשרת." });
        setResumeState({ requestId, status: "ready" });
      } catch (error) {
        if (stale || controller.signal.aborted) return;
        const status = error instanceof MovelyApiError ? error.status : 0;
        setResumeState({ requestId, status: status === 401 ? "login" : status === 403 || status === 404 ? "unavailable" : "failed" });
      } finally {
        window.clearTimeout(timeout);
        if (!stale && !controller.signal.aborted) setIsBootstrapping(false);
      }
    }
    void resume();
    return () => {
      stale = true;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [initialRequestId, isResumeIdValid, resumeAttempt, publishedMode]);

  async function refreshDrafts() {
    if (initialRequestId !== null) return;
    try {
      const requestList = await getMyMoveRequests();
      setDrafts(requestList.filter(request => request.status === "Draft"));
    } catch {
      // Keep the current list if refresh fails.
    }
  }

  function updateForm(patch: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function selectRequestType(requestType: MoveRequestType) {
    if (!publishedMode && !user && form.requestType !== requestType) {
      const previous = readLocalDraft(Date.now(), requestType);
      if (previous) {
        if (unsaved && (!rememberDraft || draftSaveFailed) && !window.confirm("פתיחת הטיוטה תחליף את הפרטים בעמוד. להמשיך?")) return;
        setForm(previous.form);
        setStepIndex(previous.step);
        setRememberDraft(true);
        setDraftSaveFailed(false);
        setValidationMode(null);
        setBanner(null);
        setStatusText("הטיוטה שוחזרה מהכרטיסייה הזאת.");
        return;
      }
      if (form.requestType) setRememberDraft(false);
    }
    updateForm({ requestType });
    if (publishedMode) { setBanner({ tone: "info", title: "סוג ההובלה עודכן בטופס בלבד", message: "הפרטים של שני הסוגים נשארים בעמוד. רק בשמירה הסופית תוחלף תכולת הגרסה לפי הסוג שנבחר, לאחר אישור מפורש." }); return; }
    setBanner({
      tone: "info",
      title: requestType === "ApartmentMove" ? "נבחרה הובלת דירה" : "נבחרה הובלה קטנה",
      message:
        user?.id && !activeRequest
          ? "המשיכו לבנות ולשמור את טיוטת הבקשה."
          : "אפשר להמשיך לעצב את הבקשה לפני ההתחברות. טיוטת השרת תיווצר כששומרים.",
    });
  }

  async function ensureSavedDraft() {
    if (publishedMode) throw new Error("אין ליצור טיוטה מתוך עריכת בקשה שפורסמה.");
    if (!form.requestType) {
      throw new Error("בחרו קודם סוג הובלה.");
    }

    if (activeRequest) {
      return activeRequest;
    }

    if (!user) {
      throw new Error("התחברו כדי ליצור את הטיוטה השמורה.");
    }

    const created = await createMoveRequest(form.requestType);
    // Retain the allocated ID even if the following update needs to be retried.
    setActiveRequest(created);
    return created;
  }

  async function saveCurrentStep() {
    if (publishedMode) return null;
    if (rejectInvalidFields(false)) throw new Error("תקנו את השדות המסומנים לפני השמירה.");
    if (!user) {
      setStatusText("המשיכו מקומית ואז התחברו כדי לשמור את הטיוטה.");
      return null;
    }

    if (!form.requestType) {
      throw new Error("בחרו קודם סוג הובלה.");
    }

    const savedRequest = await ensureSavedDraft();
    const updated = await updateMoveRequest(savedRequest.id, buildUpdatePayload(form, savedRequest.currentVersion));
    setActiveRequest(updated);
    setForm(hydrateFromRequest(updated));
    void refreshDrafts();
    return updated;
  }

  async function saveForLater() {
    if (workflowBusy || publishedMode || publishState) return;
    if (!user || !form.requestType) {
      draftPanel.current?.focus({ preventScroll: true });
      draftPanel.current?.scrollIntoView?.({ block: "center" });
      return;
    }
    if (!form.requestType || rejectInvalidFields(false)) return;
    setBusyAction("שומרים");
    setBanner(null);
    setSavedMessage(false);
    try {
      if (await saveCurrentStep()) {
        setSavedMessage(true);
        setStatusText("הטיוטה נשמרה בחשבון. אפשר להמשיך מרשימת הבקשות.");
      }
    } catch (error) {
      const message = normalizeApiError(error);
      setBanner(message);
      setStatusText(message.message);
    } finally { setBusyAction(null); }
  }

  function restoreFile(raw: string) {
    const saved = importMoveDraft(raw);
    if (!saved || activeRequest || initialRequestId !== null || publishedMode || publishState || workflowBusy) return "invalid" as const;
    if ((unsaved || rememberDraft) && !window.confirm("פתיחת הטיוטה תחליף את הפרטים בעמוד. להמשיך?")) return "cancelled" as const;
    setRememberDraft(false);
    setDraftSaveFailed(false);
    setValidationMode(null);
    setSharingChoice(null);
    setPolicyChoice(emptyPolicyChoice);
    setFocusRequest(null);
    setForm(saved.form);
    setStepIndex(saved.step);
    setBanner({ tone: "success", title: "הטיוטה נפתחה", message: "בדקו את הפרטים והתאריך לפני המשך המילוי." });
    setStatusText(user ? "הקובץ נפתח בטופס חדש. בדקו את הפרטים ושמרו את הטיוטה בחשבון." : "הקובץ נפתח בעמוד בלבד. כדי לשמור שינויים הורידו עותק חדש.");
    stepHeading.current?.focus();
    return "restored" as const;
  }

  async function handleContinue() {
    if (publishedMode) {
      if (currentStep?.key === "review") { if (!rejectInvalidFields(true)) await publishedEdit.submit(); }
      else if (!rejectInvalidFields(false)) { setStepIndex((current) => Math.min(current + 1, steps.length - 1)); setBanner(null); }
      return;
    }
    if (stepIndex === publishStepIndex) {
      await handlePublish();
      return;
    }

    if (stepIndex === accountStepIndex) {
      setStepIndex((current) => Math.min(current + 1, publishStepIndex));
      return;
    }

    if (!form.requestType) {
      setBanner({ tone: "error", title: "בחרו סוג הובלה", message: "בחרו הובלת דירה או הובלה קטנה כדי להמשיך." });
      return;
    }
    if (rejectInvalidFields(false)) return;
    setBusyAction("שומרים את השלב");
    try {
      if (user && form.requestType) {
        await saveCurrentStep();
      } else {
        setStatusText(rememberDraft && !draftSaveFailed ? "השינויים נשמרים בכרטיסייה הזאת." : "עובדים מקומית. התחברו כשתהיו מוכנים לשמור.");
      }
      setStepIndex((current) => Math.min(current + 1, publishStepIndex));
      setBanner({
        tone: "success",
        title: user ? "השלב נשמר" : "אפשר להמשיך",
        message:
          user
            ? "הטיוטה נשמרה בשרת."
            : "הפרטים נשארים בעמוד. מצב שמירת הטיוטה מוצג מתחת לטופס.",
      });
    } catch (error) {
      const normalized = normalizeApiError(error);
      setBanner(normalized);
      setStatusText(normalized.message);
    } finally {
      setBusyAction(null);
    }
  }

  function handleBack() {
    setStepIndex((current) => Math.max(current - 1, 0));
  }

  async function handleResumeDraft(requestId: string) {
    if (unsaved && !window.confirm("פתיחת הטיוטה תחליף את הפרטים בעמוד. להמשיך?")) return;
    setBusyAction("טוענים טיוטה");
    try {
      const request = await getMoveRequest(requestId);
      if (!user || request.id !== requestId || request.customerUserId !== user.id || request.status !== "Draft") {
        throw new Error("לא ניתן להמשיך את הטיוטה הזאת. בדקו את רשימת הבקשות בחשבון.");
      }
      setSharingChoice(null);
      setSavedMessage(false);
      setActiveRequest(request);
      setForm(hydrateFromRequest(request));
      setValidationMode(null);
      setFocusRequest(null);
      setStepIndex(inferStepIndex(request));
      setStatusText(`טיוטה ${request.id.slice(0, 8)} נטענה.`);
      setBanner({
        tone: "info",
        title: "הטיוטה חודשה",
        message: "אפשר להמשיך כעת מהמצב שנשמר בשרת.",
      });
    } catch (error) {
      const normalized = normalizeApiError(error);
      setBanner(normalized);
    } finally {
      setBusyAction(null);
    }
  }

  function handleSignedIn(signedIn: CurrentUser) {
    clearLocalDraft();
    setRememberDraft(false);
    setUser(signedIn);
    setStatusText(`מחוברים כ-${signedIn.firstName}.`);
    setBanner({ tone: "success", title: "התחברות הצליחה", message: signedIn.phoneVerified ? "מספר הטלפון כבר מאומת." : "אמתו את מספר הטלפון לפני הפרסום." });
    void refreshDrafts();
  }

  async function handleLogoutClick() {
    setBusyAction("מתנתקים");
    try {
      await logout();
      clearLocalDraft();
      setRememberDraft(false);
      setSavedMessage(false);
      setForm(makeFormState());
      setValidationMode(null);
      setFocusRequest(null);
      setStepIndex(0);
      setDrafts([]);
      setPublishState(null);
      setUser(null);
      setPolicyChoice(emptyPolicyChoice);
      setSharingChoice(null);
      setActiveRequest(null);
      if (initialRequestId !== null) setResumeState({ requestId: initialRequestId, status: "login" });
      setStatusText("התנתקתם.");
      setBanner({
        tone: "info",
        title: "התנתקתם",
        message: "פרטי הבקשה הוסרו מהעמוד. טיוטות שנשמרו בחשבון יישארו בחשבון.",
      });
    } catch (error) {
      const normalized = normalizeApiError(error);
      setBanner(normalized);
    } finally {
      setBusyAction(null);
    }
  }

  async function handlePublish() {
    if (publishedMode) return;
    if (rejectInvalidFields(true)) return;
    setBusyAction("מפרסמים");
    try {
      if (!user) {
        setStepIndex(accountStepIndex);
        setBanner({
          tone: "warning",
          title: "נדרשת התחברות",
          message: "צרו או אשרו את החשבון לפני פרסום הבקשה.",
        });
        return;
      }

      if (!user.phoneVerified) {
        setStepIndex(accountStepIndex);
        setBanner({
          tone: "warning",
          title: "נדרש אימות טלפון",
          message: "אמתו את מספר הטלפון לפני פרסום הבקשה.",
        });
        return;
      }

      if (!user.hasCurrentPolicyAcceptance) {
        if (!policyChoice.adultConfirmed || !policyChoice.acceptTerms) {
          setStepIndex(accountStepIndex);
          throw new Error("אשרו גיל 18 ומעלה ואת תנאי השימוש לאחר קריאת הודעת הפרטיות.");
        }
        await acceptPolicies(policyPayload(policyChoice));
        setUser({ ...user, hasCurrentPolicyAcceptance: true });
      }
      if (!activeRequest || sharingChoice?.requestId !== activeRequest.id || sharingChoice.maxRecipients !== activeRequest.maxLeadBuyers) {
        setStepIndex(accountStepIndex);
        throw new Error("שמרו את הטיוטה ואשרו בנפרד את העברת פרטי הקשר למובילים לפני הפרסום.");
      }
      const savedRequest = await saveCurrentStep();
      if (!savedRequest) throw new Error("לא ניתן לפרסם לפני שמירת הבקשה.");
      if (savedRequest.id !== sharingChoice.requestId || savedRequest.maxLeadBuyers !== sharingChoice.maxRecipients) {
        setSharingChoice(null);
        throw new Error("מגבלת המובילים השתנתה. קראו ואשרו שוב את הודעת העברת הפרטים.");
      }
      const response = await publishMoveRequest(savedRequest.id, {
        shareContacts: true, disclosureVersion: LEGAL_DRAFT_VERSION, maxRecipients: sharingChoice.maxRecipients,
      });
      clearLocalDraft();
      setRememberDraft(false);
      setValidationMode(null);
      setFocusRequest(null);
      setPublishState(response);
      setActiveRequest(response.moveRequest);
      setForm(hydrateFromRequest(response.moveRequest));
      setStepIndex(publishStepIndex);
      setStatusText("הבקשה פורסמה.");
      setBanner({
        tone: response.potentialDuplicateExists ? "warning" : "success",
        title: response.potentialDuplicateExists ? "זוהתה כפילות אפשרית" : "פורסם",
        message: response.potentialDuplicateExists
          ? "נראה שכבר יש לכם בקשה פעילה דומה."
          : "בקשת הלקוח שלכם כעת פעילה.",
      });
      await refreshDrafts();
    } catch (error) {
      const normalized = normalizeApiError(error);
      setBanner(normalized);
      setStatusText(normalized.message);
    } finally {
      setBusyAction(null);
    }
  }

  function handleStartNewRequest() {
    setSharingChoice(null);
    clearLocalDraft();
    setRememberDraft(false);
    setSavedMessage(false);
    setActiveRequest(null);
    setPublishState(null);
    setForm(makeFormState());
      setValidationMode(null);
      setFocusRequest(null);
    setStepIndex(0);
    setBanner({
      tone: "info",
      title: "מוכנים לבקשה חדשה",
      message: "בחרו סוג הובלה והתחילו מחדש.",
    });
    setStatusText("מוכנים להתחיל.");
  }

  function renderBanner() {
    if (!banner) {
      return null;
    }

    const toneClasses: Record<BannerTone, string> = {
      info: "border-sky-200 bg-sky-50 text-sky-950",
      success: "border-emerald-200 bg-emerald-50 text-emerald-950",
      warning: "border-amber-200 bg-amber-50 text-amber-950",
      error: "border-rose-200 bg-rose-50 text-rose-950",
    };

    return (
      <div className={`rounded-[24px] border px-4 py-4 shadow-sm ${toneClasses[banner.tone]}`}>
        <p className="text-sm font-semibold">{banner.title}</p>
        <p className="mt-1 text-sm leading-6">{banner.message}</p>
      </div>
    );
  }

  function renderInputLabel(label: string, hint?: string) {
    return (
      <div className="space-y-1">
        <span className="block text-sm font-semibold text-slate-900">{label}</span>
        {hint ? <span className="block text-sm leading-6 text-slate-500">{hint}</span> : null}
      </div>
    );
  }

  function renderMoveTypeStep() {
    return (
      <div className="space-y-4">
        <div {...fieldProps("requestType")} tabIndex={-1} role="group" aria-label="סוג הובלה" className="grid gap-4 md:grid-cols-2">
          {MOVE_TYPE_OPTIONS.map((option) => {
            const selected = form.requestType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => selectRequestType(option.value)}
                className={`rounded-[24px] border p-4 text-left transition duration-200 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                  selected
                    ? "border-slate-900 bg-slate-950 text-white shadow-[0_20px_50px_rgba(15,23,42,0.18)]"
                    : "border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <Icon className="mb-3" name={option.value === "SmallMove" ? "box" : "house"} />
                <p className="text-lg font-semibold">{option.title}</p>
                <p className={`mt-2 text-sm leading-6 ${selected ? "text-slate-200" : "text-slate-600"}`}>
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>
        {renderFieldError("requestType")}
        {!user ? (
          <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
            אפשר לבחור עכשיו סוג הובלה ולהמשיך לעצב את הבקשה מקומית. התחברו כשתהיו מוכנים לשמור
            את הטיוטה בשרת.
          </div>
        ) : null}
      </div>
    );
  }

  function renderRouteFields(prefix: "pickup" | "destination", title: string, mode: "route" | "access" | "combined" = "combined") {
    const data = form[prefix];
    const cityProps = fieldProps(`${prefix}.city`);
    return (
      <fieldset className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
        <legend className="address-label"><Icon name="pin" width="19" height="19" />{title}</legend>
        {mode !== "access" && <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="space-y-2">
            {renderInputLabel("עיר (חובה לפרסום)", "השתמשו בשם העיר המדויק במסלול ההובלה.")}
            <input {...cityProps} dir="auto"
              aria-label={`${title} עיר`}
              aria-required="true"
              aria-describedby={[cityProps["aria-describedby"], `${localityListId}-hint`].filter(Boolean).join(" ")}
              list={localityListId}
              autoComplete={`section-${prefix} address-level2`}
              maxLength={120} value={data.city ?? ""}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  [prefix]: { ...current[prefix], city: event.target.value },
                }))
              }
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
            />
            {renderFieldError(`${prefix}.city`)}
          </label>
          <label className="space-y-2">
            {renderInputLabel("כתובת מדויקת (חובה לפרסום)", "רחוב, מספר בית ודירה, אם יש.")}
            <input {...fieldProps(`${prefix}.exactAddress`)} dir="auto"
              aria-label={`${title} כתובת מדויקת`}
              aria-required="true"
              autoComplete={`section-${prefix} street-address`}
              maxLength={300} value={data.exactAddress ?? ""}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  [prefix]: { ...current[prefix], exactAddress: event.target.value },
                }))
              }
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
            />
            {renderFieldError(`${prefix}.exactAddress`)}
          </label>
        </div>}
        {mode !== "route" && <details className="access-details mt-3" open={mode === "access" ? true : undefined}>
          <summary className="min-h-12 py-3 font-semibold text-sky-800">קומה, מעלית וגישה לבניין</summary>
          <div className="grid gap-4 pt-3 md:grid-cols-2">
          <label className="space-y-2">
            {renderInputLabel("קומה", "לא חובה, אבל מועיל לתכנון הגישה.")}
            <input {...fieldProps(`${prefix}.floor`)}
              type="number"
              aria-label={`${title} קומה`}
              value={data.floor ?? ""}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  [prefix]: { ...current[prefix], floor: event.target.value ? Number(event.target.value) : null },
                }))
              }
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
            />
            {renderFieldError(`${prefix}.floor`)}
          </label>
          <div className="space-y-2">
            {renderInputLabel("מעלית", "כן או לא.")}
            <div className="grid grid-cols-2 gap-2">
              {["כן", "לא"].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={data.hasElevator === (value === "כן")}
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      [prefix]: {
                        ...current[prefix],
                        hasElevator: current[prefix].hasElevator === (value === "כן") ? null : value === "כן",
                        elevatorFurnitureSuitability: value === "כן" && current[prefix].hasElevator !== true
                          ? current[prefix].elevatorFurnitureSuitability : "Unknown",
                      },
                    }))
                  }
                  className={`rounded-2xl border px-4 py-3 text-sm font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                    data.hasElevator === (value === "כן")
                      ? "border-slate-900 bg-slate-950 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2 md:col-span-2">
            {renderInputLabel("מעלית מתאימה לרהיטים גדולים", "בחרו את ההתאמה הקרובה ביותר למעלית בבניין.")}
            <div className="grid gap-2 md:grid-cols-3">
              {[
                { value: "Unknown" as const, label: "לא יודע/ת" },
                { value: "Yes" as const, label: "כן" },
                { value: "No" as const, label: "לא" },
              ].map((option) => (
                <button
                  type="button"
                  key={option.value}
                  aria-pressed={data.elevatorFurnitureSuitability === option.value}
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      [prefix]: {
                        ...current[prefix],
                        hasElevator: option.value === "Yes" ? true : current[prefix].hasElevator,
                        elevatorFurnitureSuitability: option.value,
                      },
                    }))
                  }
                  className={`rounded-2xl border px-4 py-3 text-sm font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                    data.elevatorFurnitureSuitability === option.value
                      ? "border-slate-900 bg-slate-950 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <label className="space-y-2">
            {renderInputLabel("מדרגות / הערות גישה", "תארו מדרגות, פניות חדות או מגבלות גישה אחרות.")}
            <textarea {...fieldProps(`${prefix}.stairsInfo`)} maxLength={500}
              aria-label={`${title} מדרגות או הערות גישה`}
              value={data.stairsInfo ?? ""}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  [prefix]: { ...current[prefix], stairsInfo: event.target.value },
                }))
              }
              rows={3}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
            />
            {renderFieldError(`${prefix}.stairsInfo`)}
          </label>
          <label className="space-y-2">
            {renderInputLabel("גישה למשאית / חניה", "תארו את מסלול ההעמסה ואת הגישה מהכביש.")}
            <textarea {...fieldProps(`${prefix}.truckAccessInfo`)} maxLength={500}
              aria-label={`${title} גישה למשאית או חניה`}
              value={data.truckAccessInfo ?? ""}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  [prefix]: { ...current[prefix], truckAccessInfo: event.target.value },
                }))
              }
              rows={3}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
            />
            {renderFieldError(`${prefix}.truckAccessInfo`)}
          </label>
          <label className="space-y-2">
            {renderInputLabel("מרחק חניה", "כמה רחוקה המשאית מהכניסה?")}
            <input {...fieldProps(`${prefix}.parkingDistanceMeters`)}
              type="number"
              aria-label={`${title} מרחק חניה`}
              value={data.parkingDistanceMeters ?? ""}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  [prefix]: {
                    ...current[prefix],
                    parkingDistanceMeters: event.target.value ? Number(event.target.value) : null,
                  },
                }))
              }
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
            />
            {renderFieldError(`${prefix}.parkingDistanceMeters`)}
          </label>
          </div>
        </details>}
      </fieldset>
    );
  }

  function renderSmallMoveItems() {
    function add(preset?: typeof QUICK_ITEMS[number]) {
      const id = crypto.randomUUID();
      setForm(current => ({ ...current, smallMoveItems: addSmallMoveItem(current.smallMoveItems, id, preset) }));
    }
    return (
      <div className="space-y-4">
        <div className="quick-items" role="group" aria-label="הוספה מהירה">
          {QUICK_ITEMS.map(preset => <button type="button" key={preset.label} onClick={() => add(preset)}>
            <Icon name={preset.icon} />{preset.label}<span aria-hidden="true">+</span>
          </button>)}
        </div>
        {form.smallMoveItems.map((item, index) => (
          <div key={item.id} className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-semibold text-slate-900">פריט {index + 1}</p>
                <div className="grid gap-2 md:grid-cols-2">
                  <label className="space-y-2">
                    {renderInputLabel("קטגוריה")}
                    <select
                      aria-label="קטגוריה"
                      value={item.smallMoveCategory}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          smallMoveItems: current.smallMoveItems.map((row) =>
                            row.id === item.id
                              ? { ...row, smallMoveCategory: event.target.value as SmallMoveItemCategory }
                              : row,
                          ),
                        }))
                      }
                      className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                    >
                      {SMALL_MOVE_CATEGORIES.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-2">
                    {renderInputLabel("שם / תיאור", "שם ברור של הפריט עוזר למובילים להעריך את המאמץ.")}
                    <input {...fieldProps(`smallMoveItems.${item.id}.name`)} maxLength={160}
                      value={item.name}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          smallMoveItems: current.smallMoveItems.map((row) =>
                            row.id === item.id ? { ...row, name: event.target.value } : row,
                          ),
                        }))
                      }
                      className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                    />
                    {renderFieldError(`smallMoveItems.${item.id}.name`)}
                  </label>
                </div>
                <div className="max-w-32">
                  <label className="space-y-2">
                    {renderInputLabel("כמות")}
                    <input {...fieldProps(`smallMoveItems.${item.id}.quantity`, `כמות בפריט ${index + 1}`)}
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          smallMoveItems: current.smallMoveItems.map((row) =>
                            row.id === item.id ? { ...row, quantity: Number(event.target.value) } : row,
                          ),
                        }))
                      }
                      className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                    />
                    {renderFieldError(`smallMoveItems.${item.id}.quantity`)}
                  </label>
                </div>
                <details className="small-item-measures">
                  <summary>מידות ומשקל (רשות)</summary>
                  <div className="grid gap-3 md:grid-cols-2">
                    {([
                      ["lengthCm", 'אורך ס"מ'], ["widthCm", 'רוחב ס"מ'],
                      ["heightCm", 'גובה ס"מ'], ["approximateWeightKg", 'משקל משוער ק"ג'],
                    ] as const).map(([key, label]) => {
                      const field = `smallMoveItems.${item.id}.${key}`;
                      return <label key={key} className="space-y-2">
                        {renderInputLabel(label)}
                        <input {...fieldProps(field, `${label} · ${index + 1}`)} type="number" min={0} step="any"
                          value={item[key]} onChange={event => {
                            const value = event.target.value;
                            setForm(current => ({ ...current, smallMoveItems: current.smallMoveItems.map(row =>
                              row.id === item.id ? { ...row, [key]: value } : row) }));
                          }}
                          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base focus:border-slate-900" />
                        {renderFieldError(field)}
                      </label>;
                    })}
                  </div>
                </details>
              </div>
              <button
                type="button"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    smallMoveItems: current.smallMoveItems.filter((row) => row.id !== item.id),
                  }))
                }
                className="rounded-full border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                <Icon name="trash" width="17" height="17" />הסרה
              </button>
            </div>
          </div>
        ))}

        {renderFieldError("smallMoveItems")}
        <button {...fieldProps("smallMoveItems")}
          type="button"
          onClick={() => add()}
          className="rounded-full border border-dashed border-slate-300 px-4 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 cursor-pointer"
        >
          <Icon name="plus" width="18" height="18" />הוסיפו פריט נוסף
        </button>
      </div>
    );
  }

  function renderInventoryNumbers(collection: "apartmentInventory" | "specialItems", item: FormState["apartmentInventory"][number] | FormState["specialItems"][number]) {
    return <div className="mt-4 space-y-4">
      <label className="block space-y-2">
        {renderInputLabel("כמות", "מספר שלם, לפחות 1.")}
        <input {...fieldProps(`${collection}.${item.id}.quantity`, `כמות ${item.name || "הפריט"}`)} type="number" min={1} step={1} value={item.quantity}
          onChange={(event) => setForm((current) => ({ ...current, [collection]: current[collection].map((row) => row.id === item.id ? { ...row, quantity: Number(event.target.value) } : row) }))}
          className="field-control" />
        {renderFieldError(`${collection}.${item.id}.quantity`)}
      </label>
      {"lengthCm" in item && <details className="rounded-xl border border-slate-200 p-3">
        <summary className="min-h-11 cursor-pointer font-semibold">מידות ומשקל (רשות)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {([["lengthCm", "אורך בסנטימטרים"], ["widthCm", "רוחב בסנטימטרים"], ["heightCm", "גובה בסנטימטרים"], ["approximateWeightKg", "משקל בקילוגרמים"]] as const).map(([key, label]) => <label key={key} className="space-y-2">
            {renderInputLabel(label)}
            <input {...fieldProps(`${collection}.${item.id}.${key}`, `${label} - ${item.name || "הפריט"}`)} type="number" min={0} step="any" value={item[key]}
              onChange={(event) => setForm((current) => ({ ...current, apartmentInventory: current.apartmentInventory.map((row) => row.id === item.id ? { ...row, [key]: event.target.value } : row) }))}
              className="field-control" />
            {renderFieldError(`${collection}.${item.id}.${key}`)}
          </label>)}
        </div>
      </details>}
    </div>;
  }

  function renderApartmentInventory() {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
          {APARTMENT_INVENTORY_OPTIONS.map((option) => {
            const selected = form.apartmentInventory.some((item) => item.apartmentInventoryType === option.value);
            return (
              <button
                key={option.value}
                aria-pressed={selected}
                type="button"
                onClick={() =>
                  setForm((current) => {
                    const alreadySelected = current.apartmentInventory.some(
                      (item) => item.apartmentInventoryType === option.value,
                    );
                    if (alreadySelected) {
                      return {
                        ...current,
                        apartmentInventory: current.apartmentInventory.filter(
                          (item) => item.apartmentInventoryType !== option.value,
                        ),
                      };
                    }

                    return {
                      ...current,
                      apartmentInventory: [
                        ...current.apartmentInventory,
                        {
                          id: crypto.randomUUID(),
                          apartmentInventoryType: option.value,
                          name: option.label,
                          description: "",
                          quantity: 1,
                          lengthCm: "",
                          widthCm: "",
                          heightCm: "",
                          approximateWeightKg: "",
                        },
                      ],
                    };
                  })
                }
                className={`rounded-[20px] border p-4 text-left transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                  selected
                    ? "border-slate-900 bg-slate-950 text-white"
                    : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
                }`}
              >
                <p className="item-label font-semibold"><Icon name={selected ? "check" : "plus"} width="18" height="18" />{option.label}</p>
                <p className={`mt-1 text-sm leading-6 ${selected ? "text-slate-200" : "text-slate-500"}`}>
                  {option.hint}
                </p>
              </button>
            );
          })}
        </div>
        <div className="space-y-3">
          {form.apartmentInventory.map((item) => (
            <div key={item.id} className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{APARTMENT_INVENTORY_OPTIONS.find((option) => option.value === item.apartmentInventoryType)?.label ?? item.name}</p>
                    <p className="text-sm leading-6 text-slate-500">נבחר עבור תכולת הדירה.</p>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="space-y-2">
                      {renderInputLabel("שם תצוגה", "שנו את השם אם צריך עוד פירוט.")}
                      <input {...fieldProps(`apartmentInventory.${item.id}.name`)} maxLength={160}
                        value={item.name}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            apartmentInventory: current.apartmentInventory.map((row) =>
                              row.id === item.id ? { ...row, name: event.target.value } : row,
                            ),
                          }))
                        }
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                      />
                      {renderFieldError(`apartmentInventory.${item.id}.name`)}
                    </label>
                    <label className="space-y-2">
                      {renderInputLabel("תיאור", "מידע נוסף אופציונלי.")}
                      <input {...fieldProps(`apartmentInventory.${item.id}.description`)} maxLength={500}
                        value={item.description}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            apartmentInventory: current.apartmentInventory.map((row) =>
                              row.id === item.id ? { ...row, description: event.target.value } : row,
                            ),
                          }))
                        }
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                      />
                      {renderFieldError(`apartmentInventory.${item.id}.description`)}
                    </label>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      apartmentInventory: current.apartmentInventory.filter((row) => row.id !== item.id),
                    }))
                  }
                className="rounded-full border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                  <Icon name="trash" width="17" height="17" />הסרה
                </button>
              </div>
              {renderInventoryNumbers("apartmentInventory", item)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderSpecialItems(allowAdding = true) {
    return (
      <div className="space-y-4">
        {form.requestType === "ApartmentMove" && <div className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm font-semibold text-slate-900">שירותים נוספים</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {[
              {
                key: "furnitureDisassembly",
                label: "פירוק רהיטים",
                checked: form.furnitureDisassembly,
              },
              {
                key: "furnitureAssembly",
                label: "הרכבת רהיטים",
                checked: form.furnitureAssembly,
              },
              {
                key: "packingAssistance",
                label: "סיוע באריזה",
                checked: form.packingAssistance,
              },
              {
                key: "packingMaterials",
                label: "חומרי אריזה",
                checked: form.packingMaterials,
              },
            ].map((option) => (
              <button
                type="button"
                key={option.key}
                aria-pressed={option.checked}
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    [option.key]: !current[option.key as keyof FormState],
                  }))
                }
                className={`rounded-[20px] border px-4 py-3 text-left text-sm font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                  option.checked
                    ? "border-slate-900 bg-slate-950 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>}

        {allowAdding && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {SPECIAL_ITEM_OPTIONS.map((option) => {
            const selected = form.specialItems.some((item) => item.specialItemType === option.value);
            return (
              <button
                type="button"
                key={option.value}
                aria-pressed={selected}
                onClick={() =>
                  setForm((current) => {
                    const selectedAlready = current.specialItems.some(
                      (item) => item.specialItemType === option.value,
                    );
                    if (selectedAlready) {
                      return {
                        ...current,
                        specialItems: current.specialItems.filter((item) => item.specialItemType !== option.value),
                      };
                    }

                    return {
                      ...current,
                      specialItems: [
                        ...current.specialItems,
                        {
                          id: crypto.randomUUID(),
                          specialItemType: option.value,
                          name: option.label,
                          description: "",
                          quantity: 1,
                        },
                      ],
                    };
                  })
                }
                className={`rounded-[20px] border p-4 text-left transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                  selected
                    ? "border-slate-900 bg-slate-950 text-white"
                    : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
                }`}
              >
                <p className="item-label font-semibold"><Icon name={selected ? "check" : "plus"} width="18" height="18" />{option.label}</p>
                <p className={`mt-1 text-sm leading-6 ${selected ? "text-slate-200" : "text-slate-500"}`}>
                  סמנו כשהמוביל צריך לתכנן טיפול מיוחד.
                </p>
              </button>
            );
          })}
        </div>}

        <div className="space-y-3">
          {form.specialItems.map((item) => (
            <div key={item.id} className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{SPECIAL_ITEM_OPTIONS.find((option) => option.value === item.specialItemType)?.label ?? item.name}</p>
                    <p className="text-sm leading-6 text-slate-500">נבחר כפריט הדורש טיפול מיוחד.</p>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="space-y-2">
                      {renderInputLabel("שם תצוגה", "שנו את השם אם צריך עוד פירוט.")}
                      <input {...fieldProps(`specialItems.${item.id}.name`)} maxLength={160}
                        value={item.name}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            specialItems: current.specialItems.map((row) =>
                              row.id === item.id ? { ...row, name: event.target.value } : row,
                            ),
                          }))
                        }
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                      />
                      {renderFieldError(`specialItems.${item.id}.name`)}
                    </label>
                    <label className="space-y-2">
                      {renderInputLabel("תיאור", "מידע נוסף אופציונלי.")}
                      <input {...fieldProps(`specialItems.${item.id}.description`)} maxLength={500}
                        value={item.description}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            specialItems: current.specialItems.map((row) =>
                              row.id === item.id ? { ...row, description: event.target.value } : row,
                            ),
                          }))
                        }
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                      />
                      {renderFieldError(`specialItems.${item.id}.description`)}
                    </label>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      specialItems: current.specialItems.filter((row) => row.id !== item.id),
                    }))
                  }
                className="rounded-full border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
              >
                  <Icon name="trash" width="17" height="17" />הסרה
                </button>
              </div>
              {renderInventoryNumbers("specialItems", item)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderApartmentStep() {
    const boxKeys = {
      small: "smallBoxes",
      medium: "mediumBoxes",
      large: "largeBoxes",
    } as const;

    return (
      <div className="space-y-4">
        <fieldset {...fieldProps("apartmentRooms")} tabIndex={-1} className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
          <legend className="px-2 text-sm font-semibold text-slate-900">גודל הדירה (חובה לפרסום)</legend>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {ROOM_OPTIONS.map((rooms) => (
              <button
                type="button"
                key={rooms}
                onClick={() => updateForm({ apartmentRooms: rooms })}
                aria-pressed={form.apartmentRooms === rooms}
                aria-label={rooms === 1 ? "חדר אחד" : `${rooms} חדרים`}
                className={`rounded-2xl border px-4 py-3 text-sm font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                  form.apartmentRooms === rooms
                    ? "border-slate-900 bg-slate-950 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {rooms}
              </button>
            ))}
          </div>
          <select className="field-control mt-3" aria-label="מספר חדרים מ־9 עד 20"
            value={form.apartmentRooms && form.apartmentRooms > 8 ? form.apartmentRooms : ""}
            onChange={event => updateForm({ apartmentRooms: Number(event.target.value) || null })}>
            <option value="">מספר חדרים נוסף</option>
            {Array.from({ length: 12 }, (_, index) => index + 9).map(rooms =>
              <option value={rooms} key={rooms}>{`${rooms} חדרים`}</option>)}
          </select>
          {renderFieldError("apartmentRooms")}
        </fieldset>

        <fieldset className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
          <legend className="px-2 text-sm font-semibold text-slate-900">ארגזים</legend>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {BOX_TYPE_OPTIONS.map((option) => (
              <div key={option.key} className="rounded-[20px] border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-900">{option.label}</p>
                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={`הפחתת ${option.label}`}
                    disabled={form[boxKeys[option.key]] === 0}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        [boxKeys[option.key]]: Math.max(
                          0,
                          current[boxKeys[option.key]] - 1,
                        ),
                      }))
                    }
                    className="h-11 w-11 rounded-full border border-slate-300 text-lg font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                  >
                    -
                  </button>
                  <input {...fieldProps(boxKeys[option.key])}
                    type="number"
                    aria-label={`כמות ${option.label}`}
                    step={1}
                    min={0}
                    value={form[boxKeys[option.key]]}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        [boxKeys[option.key]]: Number(event.target.value),
                      }))
                    }
                    className="w-20 rounded-2xl border border-slate-300 px-3 py-2 text-center text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
                  />
                  {renderFieldError(boxKeys[option.key])}
                  <button
                    type="button"
                    aria-label={`הוספת ${option.label}`}
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        [boxKeys[option.key]]: current[boxKeys[option.key]] + 1,
                      }))
                    }
                    className="h-11 w-11 rounded-full border border-slate-300 text-lg font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        </fieldset>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">רהיטים ותכולה</h3>
              <p className="text-sm leading-6 text-slate-500">הוסיפו את הפריטים המשפיעים ביותר על הצעת המחיר.</p>
            </div>
          </div>
          {renderApartmentInventory()}
        </div>
      </div>
    );
  }

  function renderScheduleStep() {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-2">
            {renderInputLabel("תאריך הובלה (חובה לפרסום)", "בחרו את התאריך המועדף.")}
            <input {...fieldProps("moveDate", "תאריך הובלה (חובה לפרסום)")}
              type="date"
              aria-required="true"
              min={israelCalendarDate()}
              value={form.moveDate}
              onChange={(event) => updateForm({ moveDate: event.target.value })}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
            />
            {renderFieldError("moveDate")}
          </label>
          <div {...fieldProps("preferredTime")} tabIndex={-1} role="group" aria-label="שעה מועדפת" className="space-y-2">
            {renderInputLabel("שעה מועדפת (חובה לפרסום)", "בחרו את חלון ההגעה.")}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PREFERRED_TIME_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  aria-pressed={form.preferredTime === option.value}
                  onClick={() => updateForm({ preferredTime: option.value })}
                  className={`rounded-2xl border px-4 py-3 text-sm font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                    form.preferredTime === option.value
                      ? "border-slate-900 bg-slate-950 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {renderFieldError("preferredTime")}
          </div>
          <div {...fieldProps("dateFlexibility")} tabIndex={-1} role="group" aria-label="גמישות בתאריך" className="space-y-2 md:col-span-2">
            {renderInputLabel("גמישות בתאריך (חובה לפרסום)", "ציינו עד כמה התאריך קשיח.")}
            <div className="grid gap-2 md:grid-cols-4">
              {DATE_FLEXIBILITY_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  aria-pressed={form.dateFlexibility === option.value}
                  onClick={() => updateForm({ dateFlexibility: option.value })}
                  className={`rounded-2xl border px-4 py-3 text-sm font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                    form.dateFlexibility === option.value
                      ? "border-slate-900 bg-slate-950 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {renderFieldError("dateFlexibility")}
          </div>
          <div className="space-y-2 md:col-span-2">
            {renderInputLabel("טווח תקציב (רשות)", "בחרו את הטווח הקרוב ביותר לתקציב שלכם.")}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {BUDGET_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  aria-pressed={form.budgetBand === option.value}
                  onClick={() => updateForm({ budgetBand: form.budgetBand === option.value ? null : option.value })}
                  className={`rounded-[20px] border p-4 text-left transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                    form.budgetBand === option.value
                      ? "border-slate-900 bg-slate-950 text-white"
                      : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  <p className="text-sm font-semibold">{option.label}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  function renderNotesSection() {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm leading-7 text-sky-950">
          העלאת תמונות עדיין אינה זמינה. בינתיים אפשר לתאר פריטים, גודל או בעיות גישה בהערות למטה.
        </div>

        <label className="space-y-2 block">
          {renderInputLabel("הערות (רשות)", "ספרו למובילים על כל דבר שלא נכנס לטופס.")}
          <textarea {...fieldProps("customerComment", "הערות (רשות)")}
            value={form.customerComment}
            onChange={(event) => updateForm({ customerComment: event.target.value })}
            rows={5}
            className="w-full rounded-[24px] border border-slate-300 bg-white px-4 py-3 text-base outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-950/10"
          />
          {renderFieldError("customerComment")}
        </label>
      </div>
    );
  }

  function renderReviewStep() {
    const isSaved = !publishedMode && !!activeRequest?.currentVersion && !unsaved;
    // Preview the current inputs, even after a jump that bypassed server saving.
    const { pickup, destination } = form;
    const schedule = form;

    return (
      <div className="space-y-4">
        {publishedMode ? <PublishedEditReview editor={publishedEdit} /> : renderContactSharing()}
        {!publishedMode && !isSaved ? (
          <div className="rounded-[24px] border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-950">
            התצוגה המקדימה עדיין מקומית. התחברו ושמרו כדי לבדוק את הבקשה שמגובה בשרת.
          </div>
        ) : null}
        <SummarySection
          title="סוג הובלה"
          value={form.requestType ? formatRequestType(form.requestType) : "לא נבחרה הובלה"}
        />
        <SummarySection
          title="מסלול"
          value={routeLabel(pickup?.city, destination?.city)}
          detail={`איסוף ${emptyString(pickup?.exactAddress) || "לא צוין"} · יעד ${emptyString(destination?.exactAddress) || "לא צוין"}`}
        />
        <SummarySection
          title="גישה באיסוף"
          value={[
            pickup?.floor != null ? `קומה ${pickup.floor}` : null,
            pickup?.hasElevator != null ? (pickup.hasElevator ? "מעלית" : "אין מעלית") : null,
            pickup?.parkingDistanceMeters != null ? `${pickup.parkingDistanceMeters} מ' מהחניה` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          detail={pickup?.stairsInfo ?? "אין עדיין הערות על מדרגות"}
        />
        <SummarySection
          title="גישה ביעד"
          value={[
            destination?.floor != null ? `קומה ${destination.floor}` : null,
            destination?.hasElevator != null ? (destination.hasElevator ? "מעלית" : "אין מעלית") : null,
            destination?.parkingDistanceMeters != null
              ? `${destination.parkingDistanceMeters} מ' מהחניה`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          detail={destination?.stairsInfo ?? "אין עדיין הערות על מדרגות"}
        />

        {form.requestType === "ApartmentMove" ? (
          <>
            <SummarySection
              title="פרטי הדירה"
              value={form.apartmentRooms ? `${form.apartmentRooms} חדרים` : "מספר החדרים לא הוגדר"}
              detail={`ארגזים: ${form.smallBoxes} קטנים, ${form.mediumBoxes} בינוניים, ${form.largeBoxes} גדולים`}
            />
            <SummarySection
              title="ארגזים ותכולה"
              value={`${form.apartmentInventory.length} פריטי תכולה`}
              detail={form.apartmentInventory.map((item) => `${item.name} × ${item.quantity}`).join(" · ") || "עדיין לא נוספה תכולה"}
            />
            <SummarySection
              title="שירותים נוספים"
              value={[
                form.furnitureDisassembly ? "פירוק" : null,
                form.furnitureAssembly ? "הרכבה" : null,
                form.packingAssistance ? "עזרה באריזה" : null,
                form.packingMaterials ? "חומרי אריזה" : null,
              ]
                .filter(Boolean)
                .join(" · ") || "לא נבחרו שירותים"}
              detail={form.specialItems.map((item) => item.name).join(" · ") || "עדיין לא נוספו פריטים מיוחדים"}
            />
          </>
        ) : (
          <SummarySection
            title="פריטים"
            value={`${form.smallMoveItems.length} פריטים`}
            detail={form.smallMoveItems.map((item) => `${item.name} × ${item.quantity}`).join(" · ") || "עדיין לא נוספו פריטים"}
          />
        )}

        <SummarySection
          title="תאריך ותקציב"
          value={schedule.moveDate && Number.isFinite(Date.parse(schedule.moveDate)) ? dateFormatter.format(new Date(schedule.moveDate)) : "התאריך לא הוגדר"}
          detail={[
            schedule?.preferredTime ? `שעה מועדפת: ${preferredTimeLabel(schedule.preferredTime)}` : null,
            schedule?.dateFlexibility ? `גמישות: ${dateFlexibilityLabel(schedule.dateFlexibility)}` : null,
            form.budgetBand ? `טווח תקציב: ${budgetLabels[form.budgetBand]}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />

        {!publishedMode && <SummarySection
          title="תמונות"
          value={form.pendingPhotos.length ? `${form.pendingPhotos.length} בחירות מקומיות` : "אין עדיין תמונות"}
          detail="גבול ההעלאה נשאר מקומי עד שיחובר אחסון האובייקטים."
        />}

        <SummarySection
          title="הערות"
          value={form.customerComment.trim() || "אין עדיין הערות"}
        />

        {!publishedMode && (publishState?.potentialDuplicateExists || activeRequest?.duplicateRisk) ? (
          <div className="rounded-[24px] border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-950">
            נראה שכבר יש לכם בקשה פעילה דומה.
            <div className="mt-3 flex flex-wrap gap-3">
              <Link
                href="#request-list"
                className="inline-flex items-center rounded-full border border-amber-300 px-4 py-2 font-medium text-amber-950 transition hover:bg-amber-100"
              >
                צפייה בבקשה קיימת
              </Link>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="inline-flex items-center rounded-full bg-amber-950 px-4 py-2 font-medium text-white transition hover:bg-amber-900 cursor-pointer"
              >
                להמשיך בכל זאת
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  function renderContactSharing() {
    if (publishState || (activeRequest && activeRequest.status !== "Draft")) return null;
    return <section className="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-base leading-7">
      <h3 className="font-bold">מי יקבל את הפרטים שלי?</h3>
      {activeRequest ? <>
        <p className="mt-2">לאחר הפרסום, עד {activeRequest.maxLeadBuyers} עסקים להובלה יוכלו לרכוש גישה לשם, לטלפון ולכתובות המדויקות בבקשה זו כדי ליצור איתכם קשר ולהציע מחיר. הפרטים האלה לא יוצגו בכרטיס הציבורי.</p>
        <p className="mt-2">זו אינה הזמנת הובלה ואין הבטחה לקבלת הצעה. גרסת בדיקה: רכישת הגישה עדיין אינה פעילה.</p>
        <label className="mt-3 flex min-h-12 cursor-pointer items-start gap-3 py-2">
          <input type="checkbox" className="mt-1.5 size-5 shrink-0 accent-slate-950"
            checked={sharingChoice?.requestId === activeRequest.id && sharingChoice.maxRecipients === activeRequest.maxLeadBuyers}
            onChange={(event) => setSharingChoice(event.target.checked ? { requestId: activeRequest.id, maxRecipients: activeRequest.maxLeadBuyers } : null)} />
          <span>אני מאשר / מאשרת העברת פרטי קשר וכתובות לעד {activeRequest.maxLeadBuyers} עסקים להובלה עבור בקשה זו.</span>
        </label>
        <p className="text-sm">ללא אישור, הבקשה תישאר טיוטה. אפשר לחזור ולערוך לפני הפרסום.</p>
      </> : <>
        <p className="mt-2">לאחר התחברות ושמירת טיוטה, תוצג כאן מגבלת המובילים ותוכלו להחליט אם לאשר את העברת הפרטים.</p>
        {user && <button type="button" className="button button-secondary mt-3" onClick={async () => {
          setBusyAction("שומרים");
          try { await saveCurrentStep(); } catch (error) { setBanner(normalizeApiError(error)); } finally { setBusyAction(null); }
        }}><Icon name="save" width="19" height="19" />שמירת טיוטה לקראת פרסום</button>}
      </>}
    </section>;
  }

  function renderAccountStep() {
    return (
      <div className="space-y-6">
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-label="אימות החשבון">
          <h3 className="text-xl font-bold text-slate-900">{user ? "החשבון שלכם" : "כניסה או יצירת חשבון"}</h3>
          {user ? <>
            <p className="text-base leading-7">מחוברים כ-{user.firstName}. {user.phoneVerified ? "מספר הטלפון מאומת." : "לפני פרסום הבקשה צריך לאמת את מספר הטלפון."}</p>
            <button type="button" disabled={Boolean(busyAction)} onClick={handleLogoutClick} className="button button-secondary"><Icon name="logout" width="19" height="19" />התנתקות</button>
            {!user.hasCurrentPolicyAcceptance && <PolicyConsentFields value={policyChoice} onChange={setPolicyChoice} disabled={Boolean(busyAction)} />}
          </> : <AccountSignIn disabled={Boolean(busyAction)} onSignedIn={handleSignedIn} onBusyChange={(busy) => setBusyAction(busy ? "מתחברים" : null)} />}
        </section>
        {user && !user.phoneVerified && <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" aria-label="אימות טלפון">
          <h3 className="text-xl font-bold text-slate-900">אימות טלפון</h3>
          <PhoneVerification key={user.id} initialPhone={user.phone ?? ""} disabled={Boolean(busyAction)}
            onBusyChange={(busy) => setBusyAction(busy ? "מאמתים טלפון" : null)}
            onVerified={(result) => {
              setUser((current) => current ? { ...current, phone: result.normalizedPhone, phoneVerified: result.phoneVerified } : current);
              setStatusText("הטלפון אומת. בדקו את האישורים לפני הפרסום.");
              void refreshDrafts();
            }} />
        </section>}
        {renderContactSharing()}
      </div>
    );
  }

  function renderPublishStep() {
    return (
      <div className="space-y-4">
        <div className="rounded-[28px] border border-emerald-200 bg-emerald-50 px-5 py-5 text-emerald-950">
          <p className="text-lg font-semibold">תודה, הפרטים נשמרו.</p>
          <p className="mt-2 text-sm leading-6">
            הבקשה פעילה ומוכנה לשלב הבא של המוצר.
          </p>
        </div>
        {publishState?.moveRequest ? (
          <SummarySection
            title="בקשה שפורסמה"
            value={publishState.moveRequest.id}
            detail={`סטטוס: ${formatRequestStatus(publishState.moveRequest.status)}. מובילים יוכלו לאתר את הבקשה הזו כשהגישה לשוק תהיה זמינה.`}
          />
        ) : null}
      </div>
    );
  }

  function renderStepBody() {
    if (!form.requestType && stepIndex > 0) {
      return (
        <div className="rounded-[24px] border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600 shadow-sm">
          בחרו קודם סוג הובלה כדי שהאשף יטען את השדות המתאימים.
        </div>
      );
    }

    switch (currentStep?.key) {
      case "move-type":
        return renderMoveTypeStep();
      case "route":
        return (
          <div className="space-y-4">
            {renderRouteFields("pickup", "איסוף", "combined")}
            {renderRouteFields("destination", "יעד", "combined")}
            <LocalitySuggestions id={localityListId} />
          </div>
        );
      case "contents":
        return <div className="space-y-6">
          {renderApartmentStep()}
          <details className="wizard-extra-fields rounded-2xl border border-slate-200 bg-white p-4">
            <summary className="min-h-12 cursor-pointer font-semibold">שירותים נוספים ופריטים מיוחדים (רשות){extraSelectionCount > 0 ? ` · ${extraSelectionCount} בחירות` : ""}</summary>
            <div className="mt-4">{renderSpecialItems()}</div>
          </details>
        </div>;
      case "items":
        return <div className="space-y-6">{renderSmallMoveItems()}
          {form.specialItems.length > 0 && <details className="rounded-2xl border border-slate-200 bg-white p-4">
            <summary className="min-h-12 cursor-pointer font-semibold">{publishedMode ? "פריטים מיוחדים מהגרסה הקודמת" : "פריטים מיוחדים שנשמרו בטיוטה"}</summary>
            <p className="mt-2 text-base leading-7">פריטים אלה נשמרו לפני שינוי סוג ההובלה. אפשר לערוך או להסיר אותם.</p>
            <div className="mt-4">{renderSpecialItems(false)}</div>
          </details>}
        </div>;
      case "schedule":
        return <div className="space-y-6">{renderScheduleStep()}{renderNotesSection()}</div>;
      case "review":
        return renderReviewStep();
      case "account":
        return renderAccountStep();
      case "publish":
        return renderPublishStep();
      default:
        return renderMoveTypeStep();
    }
  }

  const formStepCount = publishedMode ? steps.length : steps.length - 1;
  const progressStep = Math.min(stepIndex + 1, formStepCount);
  const progressLabel = stepIndex === publishStepIndex ? "הבקשה פורסמה" : `שלב ${progressStep} מתוך ${formStepCount}`;

  if (publishedMode && publishedEdit.phase !== "ready") {
    const phase = publishedEdit.phase;
    const copy = {
      loading: "בודקים את החשבון ואת הגרסה העדכנית של הבקשה…",
      login: "התחברו לחשבון שבו נוצרה הבקשה. לאחר ההתחברות חזרו לכאן ובדקו מחדש.",
      unavailable: "הבקשה אינה זמינה לעריכה בחשבון הזה. בדקו שנכנסתם לחשבון הנכון. עריכות מהחשבון הקודם הוסרו מהעמוד.",
      failed: publishedEdit.notice || "לא הצלחנו לבדוק את הבקשה. בדקו את החיבור ונסו שוב.",
      invalid: "הקישור לבקשה אינו תקין. פתחו אותה מחדש מתוך החשבון שלכם.",
    }[phase];
    return <><SiteHeader /><main id="main-content" className="site-container py-10" tabIndex={-1}>
      <section className="mx-auto max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-3xl font-bold">עריכת בקשה שפורסמה</h1>
        <p role={phase === "loading" ? "status" : "alert"} className="text-base leading-7">{copy}</p>
        <div className="flex flex-wrap gap-3">
          {(phase === "login" || phase === "unavailable") && <Link href="/auth" target="_blank" rel="noopener noreferrer" className="button button-primary">כניסה לחשבון (בכרטיסייה חדשה)</Link>}
          {phase !== "loading" && phase !== "invalid" && <button type="button" onClick={publishedEdit.refresh} className="button button-secondary">בדיקה מחדש</button>}
          <Link href="/account" className="button button-secondary">חזרה לחשבון</Link>
        </div>
      </section>
    </main></>;
  }

  if (publishedMode && publishedEdit.saved && publishedEdit.context) {
    return <><SiteHeader /><main id="main-content" className="site-container py-10" tabIndex={-1}>
      <section className="mx-auto max-w-2xl space-y-5 rounded-xl border border-emerald-200 bg-white p-6">
        <h1 className="text-3xl font-bold">השינויים נשמרו</h1>
        <p role="status" className="text-base leading-7">גרסה {publishedEdit.context.request.currentVersion.versionNumber} נשמרה בשרת, יחד עם האישור להעברת פרטים עבור גרסה זו.</p>
        <p className="text-base leading-7">מצב הפרסום תלוי בבדיקות העדכניות. השמירה אינה הזמנת הובלה ואינה מבטיחה פנייה ממוביל.</p>
        <div className="flex flex-wrap gap-3">
          <Link href={`/account/requests/${publishedEdit.context.request.id}`} className="button button-primary">צפייה בבקשה</Link>
          <button type="button" className="button button-secondary" onClick={publishedEdit.refresh}>המשך עריכה לאחר בדיקה מחדש</button>
        </div>
      </section>
    </main></>;
  }

  if (!publishedMode && initialRequestId !== null && (resumeState?.requestId !== initialRequestId || resumeState.status !== "ready")) {
    const state = !isResumeIdValid ? "invalid" : resumeState?.requestId === initialRequestId ? resumeState.status : "loading";
    const message = {
      loading: "טוענים את הטיוטה שנבחרה…",
      login: "כדי להמשיך את הטיוטה, התחברו לחשבון שבו נוצרה. לאחר ההתחברות חזרו לכאן ולחצו על בדיקה מחדש.",
      invalid: "הקישור לטיוטה אינו תקין. פתחו אותה מחדש מתוך החשבון שלכם.",
      unavailable: "הטיוטה לא נמצאה או שאינה שייכת לחשבון הזה. בדקו שהתחברתם לחשבון הנכון.",
      closed: "הבקשה הזאת כבר אינה טיוטה ולא ניתן לערוך אותה כאן. אפשר לצפות במצב שלה בחשבון.",
      failed: "לא הצלחנו לטעון את הטיוטה. בדקו את החיבור ונסו שוב. הפרטים השמורים לא שונו.",
      ready: "",
    }[state];
    return <><SiteHeader /><main id="main-content" className="site-container py-10" tabIndex={-1}>
      <section className="mx-auto max-w-2xl space-y-5 rounded-3xl border border-slate-200 bg-white p-6">
        <h1 className="text-3xl font-bold">המשך טיוטת בקשה</h1>
        <p role={state === "loading" ? "status" : "alert"} className="text-base leading-7">{message}</p>
        <div className="flex flex-wrap gap-3">
          {(state === "login" || state === "unavailable") && <Link href="/auth" target="_blank" rel="noopener noreferrer" className="button button-primary">כניסה לחשבון (בכרטיסייה חדשה)</Link>}
          {(state === "login" || state === "unavailable" || state === "failed") && <button type="button" className="button button-secondary" onClick={() => {
            setResumeState({ requestId: initialRequestId, status: "loading" });
            setIsBootstrapping(true);
            setResumeAttempt((attempt) => attempt + 1);
          }}>{state === "login" ? "בדיקה מחדש לאחר התחברות" : "נסו שוב"}</button>}
          <Link href="/account" className="button button-secondary">חזרה לחשבון</Link>
        </div>
      </section>
    </main></>;
  }

  return (
    <>
      <SiteHeader />
      <main id="main-content" className="site-container request-flow-page py-6 sm:py-10" tabIndex={-1} data-language-guard>
        <header className="request-flow-intro mb-6 max-w-3xl">
          <Link href="/" className="inline-link mt-0"><Icon name="arrow" width="18" height="18" />חזרה לדף הבית</Link>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            {publishedMode ? "עריכת בקשה שפורסמה" : "יוצרים בקשת הובלה תוך דקות."}
          </h1>
          {publishedMode && <p className="mt-4 max-w-2xl leading-7 text-slate-600">השינויים נשארים בעמוד בלבד. מעבר בין השלבים אינו שומר דבר; בסיום תבדקו את כל הפרטים ותאשרו שמירת גרסה חדשה.</p>}
        </header>

      <section className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <div
            id="wizard"
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7"
          >
            <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="wizard-line">
                  <p className="text-sm font-semibold text-sky-800">{progressLabel}</p>
                  {!publishedMode && !publishState && !isBootstrapping && (
                    <button type="button" className="draft-shortcut" disabled={workflowBusy}
                      onClick={saveForLater}>
                      <Icon name={!form.requestType ? "open" : rememberDraft && !draftSaveFailed ? "check" : "save"} />
                      {!form.requestType ? "פתיחת קובץ טיוטה" : user ? "שמירת טיוטה" : rememberDraft && !draftSaveFailed ? "נשמר בכרטיסייה" : "שמירה והמשך מאוחר יותר"}
                    </button>
                  )}
                </div>
                {user && savedMessage && !unsaved && !publishState && <p role="status" className="saved-notice">
                  <Icon name="check" />הטיוטה נשמרה בחשבון. <Link href="/account/requests">לבקשות שלי</Link>
                </p>}
                <h2 ref={stepHeading} tabIndex={-1} className="wizard-heading text-xl font-bold text-slate-950">{currentStep?.title ?? "בואו נתחיל"}</h2>
                <p className="text-sm leading-6 text-slate-500">{currentStep?.description}</p>
              </div>
            </div>

            <div className="mt-4">
              <div role="progressbar" aria-label="התקדמות בשלבי הבקשה" aria-valuemin={1} aria-valuemax={formStepCount} aria-valuenow={progressStep} aria-valuetext={progressLabel} className="step-progress">
                {steps.slice(0, formStepCount).map((step, index) =>
                  <span key={step.key} data-reached={index < progressStep} data-missing={index < stepIndex && incomplete(step.key)} />)}
              </div>
            </div>

            {!publishState && <details ref={stepNavigation} className="wizard-navigation mt-4">
              <summary>מעבר לשלב אחר</summary>
              <nav aria-label="שלבי הבקשה" className="wizard-step-tabs grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {steps.filter((step) => step.key !== "publish").map((step, index) => (
                  <button key={step.key} type="button" disabled={workflowBusy || (!form.requestType && index !== 0)}
                    aria-current={index === stepIndex ? "step" : undefined}
                    onClick={() => {
                      setStepIndex(index);
                      if (stepNavigation.current) stepNavigation.current.open = false;
                      stepHeading.current?.focus();
                    }}
                    className={`min-h-12 rounded-lg border px-4 py-3 text-start text-sm font-semibold ${index === stepIndex ? "border-sky-800 bg-sky-800 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}>
                    <span>{step.title}</span>
                    {index < stepIndex && index < 4 && <span className="step-state" aria-hidden="true">
                      {incomplete(step.key) ? <><Icon name="clock" />להשלמה</> : <Icon name="check" />}
                    </span>}
                  </button>
                ))}
              </nav>
            </details>}

            <div className="mt-6 space-y-5">
              {isBootstrapping ? <LoadingState /> : renderBanner()}
              {publishedMode && <PublishedEditStatus editor={publishedEdit} />}
              {fieldIssues.length > 0 && <section aria-labelledby="validation-heading" className="rounded-xl border border-red-200 bg-red-50 p-4">
                <h3 id="validation-heading" className="text-lg font-bold text-red-950">יש פרטים שצריך לתקן או להשלים</h3>
                <p className="mt-1 text-base leading-7 text-red-900">{publishedMode ? "לפני שמירת הגרסה החדשה צריך להשלים את הפרטים הבאים:" : "אפשר להמשיך לערוך את הטיוטה. לפני הפרסום צריך להשלים את הפרטים הבאים:"}</p>
                <ul className="mt-2 space-y-1">{fieldIssues.map((issue) => <li key={issue.field}>
                  <button type="button" disabled={busyAction !== null} className="min-h-11 text-start text-base leading-7 text-red-900 underline underline-offset-4"
                    onClick={() => { if (!validationMode) setValidationMode("complete"); focusIssue(issue); }}>{issue.message}</button>
                </li>)}</ul>
              </section>}
              <fieldset disabled={workflowBusy || editLocked} className="min-w-0">{renderStepBody()}</fieldset>
            </div>

            {canSkip && !publishState && <button type="button" className="skip-step" disabled={workflowBusy || editLocked} onClick={() => {
              setStepIndex(stepIndex + 1);
              setBanner(null);
              setValidationMode(null);
              setStatusText("אפשר לחזור לשלב הזה דרך רשימת השלבים או במסך הבדיקה.");
            }}><Icon name="skip" />דילוג בינתיים</button>}
            <div className="wizard-actions">
              {!publishState && <button
                type="button"
                onClick={handleBack}
                disabled={stepIndex === 0 || workflowBusy}
                className={`button ${
                  stepIndex === 0
                    ? "cursor-not-allowed bg-slate-200 text-slate-400"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon name="arrow" className="back-icon" width="19" height="19" />חזרה
              </button>}
              <div className="flex flex-col gap-2 sm:items-end">
                <button
                  type="button"
                  onClick={
                    publishedMode ? handleContinue : stepIndex === accountStepIndex
                      ? handlePublish
                      : stepIndex === publishStepIndex
                        ? handleStartNewRequest
                        : handleContinue
                  }
                  disabled={workflowBusy || (publishedMode && currentStep?.key === "review" && !publishedEdit.canSave)}
                  className="button button-primary disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {(publishedMode && publishedEdit.busy ? "בודקים ושומרים…" : busyAction) ??
                    (publishedMode && currentStep?.key === "review" ? "שמירת גרסה חדשה" : stepIndex === accountStepIndex
                      ? "פרסום הבקשה"
                      : stepIndex === publishStepIndex
                        ? "בקשה חדשה"
                        : "המשך")}
                  {!workflowBusy && <Icon name={stepIndex === publishStepIndex ? "plus" : stepIndex === accountStepIndex ? "send" :
                    publishedMode && currentStep.key === "review" ? "save" : "arrow"} width="20" height="20" />}
                </button>
                <span className="max-w-sm text-sm text-slate-500 sm:text-right" aria-live="polite">{publishedMode ? publishedEdit.busy ? "אל תסגרו את העמוד עד לקבלת אישור." : "השינויים נשארים בעמוד עד לשמירה הסופית." : statusText}</span>
              </div>
            </div>
            {!publishedMode && !publishState && <MoverMessage form={form} locale={UI_LOCALE} />}

            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-sky-800">
              <Link href="/help" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">צריכים עזרה? (לשונית חדשה)</Link>
              <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline">איך נשמרים הפרטים? (לשונית חדשה)</Link>
            </div>

            {!publishedMode && !activeRequest && initialRequestId === null && !isBootstrapping && !publishState && (
              <div className="draft-preference mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 ref={draftPanel} tabIndex={-1} className="draft-title"><Icon name="save" />שמירה והמשך מאוחר יותר</h3>
                {user ? <p className="text-sm leading-6">אפשר לפתוח קובץ בטופס חדש. הפרטים יישמרו בחשבון רק כשתבחרו לשמור טיוטה או להמשיך לשלב הבא.</p> : <>
                  <label className="flex min-h-12 cursor-pointer items-start gap-3">
                    <input type="checkbox" disabled={!form.requestType} checked={rememberDraft} className="mt-1 h-5 w-5 shrink-0 accent-sky-800"
                      onChange={(event) => {
                        const enabled = event.target.checked;
                        if (enabled && form.requestType && readLocalDraft(Date.now(), form.requestType) &&
                            !window.confirm("הפעולה תחליף את הטיוטה הקודמת מסוג זה בכרטיסייה. להמשיך?")) return;
                        setRememberDraft(enabled);
                        setDraftSaveFailed(enabled && !saveLocalDraft(form, stepIndex));
                        if (!enabled) clearLocalDraft(form.requestType);
                      }} />
                    <span><strong>לשמור טיוטה בכרטיסייה הזאת</strong><span className="mt-1 block text-sm leading-6 text-slate-600">כתובות והערות יישמרו עד 24 שעות מהעדכון האחרון, ללא תמונות או קודי אימות. לא מומלץ במחשב משותף.</span></span>
                  </label>
                  <p role="status" className={`mt-2 text-sm leading-6 ${draftSaveFailed ? "text-red-800" : "text-slate-600"}`}>
                    {!form.requestType ? "לבחירת שמירה בכרטיסייה, בחרו קודם את סוג ההובלה." : draftSaveFailed ? "הדפדפן לא מאפשר לשמור. אל תסגרו את העמוד לפני שמירה בחשבון." : rememberDraft ? "שמירת טיוטה מופעלת. ביטול הסימון מוחק את העותק מהדפדפן." : "הפרטים נשארים בעמוד בלבד ועלולים להימחק ברענון או בסגירה."}
                  </p>
                </>}
                <DraftFileActions name="move" description="קובץ הטיוטה מכיל כתובות והערות. שמרו אותו במכשיר פרטי ופתחו אותו כאן כשתחזרו. מחקו אותו כשאין בו צורך."
                  canDownload={!!form.requestType} disabled={workflowBusy}
                  serialize={() => exportMoveDraft(form, stepIndex)} restore={restoreFile} />
                <button type="button" className="inline-link" onClick={() => stepHeading.current?.focus()}><Icon name="arrow" className="back-icon" />חזרה לטופס</button>
              </div>
            )}
          </div>

          {initialRequestId === null ? user && <section
            id="request-list"
            className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-950">המשך בקשה</h2>
                <p className="mt-1 text-sm text-slate-500">המשיכו טיוטה שמורה מהמקום שבו עצרתם.</p>
              </div>
              <div className="text-sm text-slate-500">
                {`${drafts.length} נשמרו`}
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {drafts.length ? (
                drafts.map((draft) => (
                  <button
                    key={draft.id}
                    type="button"
                    disabled={workflowBusy}
                    onClick={() => handleResumeDraft(draft.id)}
                    className="min-h-32 rounded-lg border border-slate-200 bg-white p-4 text-left transition hover:border-slate-400 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {formatRequestType(draft.requestType)}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          {formatRequestStatus(draft.status)}
                        </p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        {draft.currentVersionNumber ? `v${draft.currentVersionNumber}` : "טיוטה"}
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-slate-600">נוצרה {dateFormatter.format(new Date(draft.createdAt))}</p>
                  </button>
                ))
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 bg-white p-5 text-sm leading-6 text-slate-500">
                  עדיין אין בקשה שמורה. התחילו למעלה והטיוטה תופיע כאן לאחר השמירה הראשונה.
                </div>
              )}
            </div>
          </section> : <Link href="/account" className="inline-link">חזרה לכל הבקשות בחשבון</Link>}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <div className="request-overview">
              <Icon name={form.requestType === "SmallMove" ? "box" : "house"} />
              <p className="eyebrow">הבקשה שלכם</p>
              <h2 className="mt-2 text-xl font-bold text-slate-950">
                {form.requestType ? formatRequestType(form.requestType) : "הובלה חדשה"}
              </h2>
              <dl className="mt-4 space-y-2 text-sm">
                <StatRow
                  label="מסלול"
                  value={
                    form.pickup.city || form.destination.city
                      ? routeLabel(form.pickup.city, form.destination.city)
                      : "הוסיפו מסלול"
                  }
                />
                <StatRow
                  label="תקציב"
                  value={form.budgetBand ? budgetLabels[form.budgetBand] : "הוסיפו תקציב"}
                />
                <StatRow
                  label="התקדמות"
                  value={progressLabel}
                />
                <StatRow
                  label="מצב שמירה"
                  value={publishedMode ? publishedEdit.dirty ? "שינויים בעמוד בלבד" : "ללא שינויים מקומיים" : user && unsaved ? "שינויים בעמוד בלבד" : activeRequest ? "טיוטה נשמרה" : user ? "מוכנים לשמירה" : rememberDraft && !draftSaveFailed ? "בכרטיסייה זו" : "בעמוד זה בלבד"}
                />
              </dl>
            </div>

          </div>
        </aside>
      </section>
      </main>
    </>
  );
}

function SummarySection({
  title,
  value,
  detail,
}: {
  title: string;
  value: React.ReactNode;
  detail?: string;
}) {
  return (
    <div className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-sm font-semibold text-slate-500">{title}</p>
      <p className="mt-2 text-base font-semibold text-slate-950">{value || "טרם צוין"}</p>
      {detail ? <p className="mt-1 text-sm leading-6 text-slate-600">{detail}</p> : null}
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3 last:border-0">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-sm font-semibold text-slate-950">{value}</dd>
    </div>
  );
}
