import { migrateLegacyDraftStep } from "./request-flow-steps";
import type { FormState } from "./request-flow-types";
import { APARTMENT_INVENTORY_OPTIONS, BUDGET_OPTIONS, DATE_FLEXIBILITY_OPTIONS,
  PREFERRED_TIME_OPTIONS, SMALL_MOVE_CATEGORIES, SPECIAL_ITEM_OPTIONS } from "./request-flow-data";

const KEY = "movely.anonymous-draft.v1";
const SMALL_KEY = KEY + ".small";
type Type = FormState["requestType"];
const TTL = 24 * 60 * 60 * 1000;
const MAX_LENGTH = 250_000;
type Draft = { version: 2; expiresAt: number; step: number; form: FormState };
type RecordValue = Record<string, unknown>;
const record = (v: unknown): v is RecordValue => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => typeof v === "string" && v.length <= 10_000;
const number = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const nullableText = (v: unknown) => v === null || text(v);
const nullableNumber = (v: unknown) => v === null || number(v);
const bool = (v: unknown) => typeof v === "boolean";
const fields = (v: unknown, rules: Record<string, (value: unknown) => boolean>) =>
  record(v) && Object.entries(rules).every(([key, test]) => test(v[key]));
const items = (v: unknown, rules: Record<string, (value: unknown) => boolean>) =>
  Array.isArray(v) && v.length <= 500 && v.every((item) => fields(item, rules));
const location = (v: unknown) => fields(v, {
  city: nullableText, exactAddress: nullableText, floor: nullableNumber,
  hasElevator: (value) => value === null || bool(value), elevatorFurnitureSuitability: nullableText,
  stairsInfo: nullableText, truckAccessInfo: nullableText, parkingDistanceMeters: nullableNumber,
});
const itemFields = { id: text, name: text, description: text, quantity: number };
const dimensions = { lengthCm: text, widthCm: text, heightCm: text, approximateWeightKg: text };
const rules = {
  requestType: (v: unknown) => v === null || v === "ApartmentMove" || v === "SmallMove",
  pickup: location, destination: location, apartmentRooms: nullableNumber,
  smallBoxes: number, mediumBoxes: number, largeBoxes: number,
  apartmentInventory: (v: unknown) => items(v, { ...itemFields, ...dimensions, apartmentInventoryType: text }),
  smallMoveItems: (v: unknown) => items(v, { ...itemFields, ...dimensions, smallMoveCategory: text }),
  specialItems: (v: unknown) => items(v, { ...itemFields, specialItemType: text }),
  furnitureDisassembly: bool, furnitureAssembly: bool, packingAssistance: bool, packingMaterials: bool,
  moveDate: text, preferredTime: nullableText, dateFlexibility: nullableText, budgetBand: nullableText,
  customerComment: text,
};

// Allow-listed form fields only. Never persist identity, credentials, OTPs,
// authentication state, server request IDs or file metadata in this adapter.
function draftFields(form: RecordValue) {
  const pick = (value: RecordValue, names: string[]) => Object.fromEntries(names.map((key) => [key, value[key]]));
  const picked = pick(form, Object.keys(rules));
  const locationKeys = ["city", "exactAddress", "floor", "hasElevator", "elevatorFurnitureSuitability", "stairsInfo", "truckAccessInfo", "parkingDistanceMeters"];
  picked.pickup = pick(form.pickup as RecordValue, locationKeys);
  picked.destination = pick(form.destination as RecordValue, locationKeys);
  for (const [key, extra] of [["apartmentInventory", "apartmentInventoryType"], ["smallMoveItems", "smallMoveCategory"], ["specialItems", "specialItemType"]]) {
    const names = [...Object.keys(itemFields), ...(key === "specialItems" ? [] : Object.keys(dimensions)), extra];
    picked[key] = (form[key] as RecordValue[]).map((item) => pick(item, names));
  }
  return { ...picked, pendingPhotos: [] };
}

type Snapshot = { step: number; form: FormState };
function snapshot(form: unknown, step: unknown): Snapshot | null {
  if (!fields(form, rules) || !Number.isInteger(step) || Number(step) < 0 || Number(step) > 5) return null;
  const clean = draftFields(form as RecordValue) as unknown as FormState;
  const allowed = (options: { value: string }[], value: unknown) => options.some(option => option.value === value);
  if ((!clean.requestType && step !== 0) ||
      (clean.preferredTime !== null && !allowed(PREFERRED_TIME_OPTIONS, clean.preferredTime)) ||
      (clean.dateFlexibility !== null && !allowed(DATE_FLEXIBILITY_OPTIONS, clean.dateFlexibility)) ||
      (clean.budgetBand !== null && !allowed(BUDGET_OPTIONS, clean.budgetBand)) ||
      [clean.pickup, clean.destination].some(location => !["Unknown", "Yes", "No"].includes(location.elevatorFurnitureSuitability)) ||
      clean.apartmentInventory.some(item => !allowed(APARTMENT_INVENTORY_OPTIONS, item.apartmentInventoryType)) ||
      clean.smallMoveItems.some(item => !allowed(SMALL_MOVE_CATEGORIES, item.smallMoveCategory)) ||
      clean.specialItems.some(item => !allowed(SPECIAL_ITEM_OPTIONS, item.specialItemType))) return null;
  if (clean.moveDate && (!/^\d{4}-\d{2}-\d{2}$/.test(clean.moveDate) || !Number.isFinite(Date.parse(clean.moveDate)) ||
      new Date(clean.moveDate).toISOString().slice(0, 10) !== clean.moveDate)) return null;
  return { step: Number(step), form: clean };
}

function remove(key: string) {
  try { window.sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
}

function readSlot(key: string, now: number): Draft | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    if (raw.length > MAX_LENGTH) { remove(key); return null; }
    const data: unknown = JSON.parse(raw);
    if (!record(data) || (data.version !== 1 && data.version !== 2) || !number(data.expiresAt) ||
        Number(data.expiresAt) <= now || Number(data.expiresAt) > now + TTL || !record(data.form) ||
        !Number.isInteger(data.step) || Number(data.step) < 0 || Number(data.step) > (data.version === 1 ? 9 : 5)) {
      remove(key); return null;
    }
    const step = data.version === 1 ? migrateLegacyDraftStep(data.form.requestType as Type, Number(data.step)) : data.step;
    const draft = snapshot(data.form, step);
    if (!draft) { remove(key); return null; }
    return { version: 2, expiresAt: Number(data.expiresAt), ...draft };
  } catch { remove(key); return null; }
}

export function clearLocalDraft(type?: Type) {
  if (type === undefined) { remove(KEY); remove(SMALL_KEY); return; }
  for (const key of [KEY, SMALL_KEY]) {
    if (readSlot(key, Date.now())?.form.requestType === type) remove(key);
  }
}

export function readLocalDraft(now = Date.now(), type?: Type): Draft | null {
  return [readSlot(KEY, now), readSlot(SMALL_KEY, now)]
    .filter((draft): draft is Draft => !!draft && (!type || draft.form.requestType === type))
    .sort((left, right) => right.expiresAt - left.expiresAt)[0] ?? null;
}

export function saveLocalDraft(form: FormState, step: number, now = Date.now()): boolean {
  try {
    const draft = snapshot(form, step);
    if (!draft) return false;
    const value = JSON.stringify({ version: 2, expiresAt: now + TTL, ...draft });
    if (value.length > MAX_LENGTH) return false;
    const previous = readSlot(KEY, now);
    const small = form.requestType === "SmallMove";
    // A previous release used one slot for either move type. Preserve that copy on migration.
    if (!small && previous?.form.requestType === "SmallMove" && !readSlot(SMALL_KEY, now)) {
      window.sessionStorage.setItem(SMALL_KEY, JSON.stringify(previous));
    }
    window.sessionStorage.setItem(small ? SMALL_KEY : KEY, value);
    if (small && (previous?.form.requestType === "SmallMove" || previous?.form.requestType === null)) remove(KEY);
    return true;
  } catch { return false; }
}

// A file belongs to the visitor. It is never automatically opened, sent to an API or used as consent.
export function exportMoveDraft(form: FormState, step: number) {
  const draft = snapshot(form, step);
  if (!draft || !form.requestType) return null;
  const raw = JSON.stringify({ format: "movely-move-1", ...draft });
  return raw.length <= MAX_LENGTH ? raw : null;
}

export function importMoveDraft(raw: string): Snapshot | null {
  try {
    if (raw.length > MAX_LENGTH) return null;
    const data: unknown = JSON.parse(raw);
    if (!record(data) || data.format !== "movely-move-1") return null;
    const draft = snapshot(data.form, data.step);
    if (!draft?.form.requestType) return null;
    for (const item of [...draft.form.smallMoveItems, ...draft.form.apartmentInventory, ...draft.form.specialItems]) {
      item.id = crypto.randomUUID();
    }
    return draft;
  } catch { return null; }
}
