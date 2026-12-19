import { clearLocalDraft, exportMoveDraft, importMoveDraft, readLocalDraft, saveLocalDraft } from "./local-draft";
import type { FormState } from "./request-flow-types";

const KEY = "movely.anonymous-draft.v1";
const location = { city: "Haifa", exactAddress: "Example 4", floor: 2, hasElevator: true, elevatorFurnitureSuitability: "Yes" as const, stairsInfo: "", truckAccessInfo: "", parkingDistanceMeters: null };
const form: FormState = {
  requestType: "ApartmentMove", pickup: location, destination: location,
  apartmentRooms: 3, smallBoxes: 1, mediumBoxes: 0, largeBoxes: 0,
  apartmentInventory: [], specialItems: [], smallMoveItems: [],
  furnitureDisassembly: false, furnitureAssembly: false, packingAssistance: false, packingMaterials: false,
  moveDate: "", preferredTime: null, dateFlexibility: null, budgetBand: null,
  customerComment: "Handle carefully", pendingPhotos: [{ id: "photo", name: "private-photo.png", sizeLabel: "10 KB" }],
};

beforeEach(() => { window.sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); });

test("restores allowed form fields and step, without photo metadata or injected credentials", () => {
  const withExtraFields = { ...form, credential: "secret", otpCode: "123456", userId: "user-1", pickup: { ...location, token: "nested-secret" } };
  expect(saveLocalDraft(withExtraFields, 2, 1000)).toBe(true);
  expect(readLocalDraft(1100)).toMatchObject({ step: 2, form: { customerComment: "Handle carefully", pendingPhotos: [] } });
  const stored = window.sessionStorage.getItem(KEY)!;
  for (const secret of ["secret", "123456", "user-1", "private-photo.png", "credential", "otpCode"]) expect(stored).not.toContain(secret);
});

test("expired drafts are removed instead of restored", () => {
  saveLocalDraft(form, 1, 1000);
  expect(readLocalDraft(1000 + 24 * 60 * 60 * 1000)).toBeNull();
  expect(window.sessionStorage.getItem(KEY)).toBeNull();
});

test.each(["{broken", JSON.stringify({ version: 1, expiresAt: 10000, step: 0, form: {} }), JSON.stringify({ version: 2 })])("corrupted or incompatible data is discarded: %s", (value) => {
  window.sessionStorage.setItem(KEY, value);
  expect(readLocalDraft(1000)).toBeNull();
  expect(window.sessionStorage.getItem(KEY)).toBeNull();
});

test("unexpected nested array contents cannot reach the form", () => {
  saveLocalDraft(form, 0, 1000);
  const stored = JSON.parse(window.sessionStorage.getItem(KEY)!);
  stored.form.apartmentInventory = [null];
  window.sessionStorage.setItem(KEY, JSON.stringify(stored));
  expect(readLocalDraft(1100)).toBeNull();
});

test("storage failure is reported and cannot crash the form", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
  expect(saveLocalDraft(form, 0)).toBe(false);
  expect(() => clearLocalDraft()).not.toThrow();
});

test("clearing a draft removes only the application draft", () => {
  window.sessionStorage.setItem("unrelated", "keep");
  saveLocalDraft(form, 0);
  clearLocalDraft();
  expect(readLocalDraft()).toBeNull();
  expect(window.sessionStorage.getItem("unrelated")).toBe("keep");
});


test.each([
  ["ApartmentMove", [0, 1, 2, 2, 2, 3, 3, 4, 5, 5]],
  ["SmallMove", [0, 1, 2, 2, 3, 4, 5, 5]],
] as const)("legacy %s drafts restore the correct group without losing content or extending expiry", (requestType, mapping) => {
  mapping.forEach((expected, oldStep) => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ version: 1, expiresAt: 10000, step: oldStep, form: { ...form, requestType } }));
    expect(readLocalDraft(1000)).toMatchObject({ version: 2, step: expected, expiresAt: 10000,
      form: { requestType, pickup: location, apartmentRooms: 3, customerComment: "Handle carefully", pendingPhotos: [] } });
  });
});

test("keeps a separate draft for each move type and removes only the chosen copy", () => {
  const now = Date.now() - 10;
  saveLocalDraft(form, 2, now);
  saveLocalDraft({ ...form, requestType: "SmallMove", customerComment: "Second" }, 3, now + 5);
  expect(readLocalDraft(now + 6, "ApartmentMove")?.form.customerComment).toBe("Handle carefully");
  expect(readLocalDraft(now + 6, "SmallMove")?.form.customerComment).toBe("Second");
  expect(readLocalDraft(now + 6)?.step).toBe(3);
  clearLocalDraft("ApartmentMove");
  expect(readLocalDraft(now + 6, "ApartmentMove")).toBeNull();
  expect(readLocalDraft(now + 6, "SmallMove")?.step).toBe(3);
  clearLocalDraft();
  expect(readLocalDraft(now + 6)).toBeNull();
});

test("a failed autosave does not erase the last good copy", () => {
  saveLocalDraft(form, 2);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Quota"); });
  expect(saveLocalDraft({ ...form, customerComment: "Changed" }, 4)).toBe(false);
  expect(readLocalDraft()?.step).toBe(2);
});

test("a visitor can reopen a portable draft without retaining identity or consent", () => {
  const extra = { ...form, userId: "other-account", shareContacts: true, customerComment: "Keep me",
    pickup: { ...form.pickup, token: "secret" } };
  const contents = exportMoveDraft(extra, 3)!;
  expect(contents).not.toMatch(/secret|other-account|shareContacts|private-photo/);
  expect(importMoveDraft(contents)).toMatchObject({ step: 3, form: { pickup: location, customerComment: "Keep me", pendingPhotos: [] } });
  expect(window.sessionStorage.length).toBe(0);
  const data = JSON.parse(contents);
  for (const invalid of [{ ...data, step: 6 }, { ...data, format: "other" },
    { ...data, form: { ...data.form, moveDate: "not-a-date" } },
    { ...data, form: { ...data.form, preferredTime: "bad" } },
    { ...data, form: { ...data.form, smallMoveItems: [null] } }]) {
    expect(importMoveDraft(JSON.stringify(invalid))).toBeNull();
  }
  expect(importMoveDraft("x".repeat(250001))).toBeNull();
  expect(importMoveDraft("{")).toBeNull();
});

test("new drafts cannot restore a false publication confirmation", () => {
  expect(saveLocalDraft(form, 6, 1000)).toBe(false);
  window.sessionStorage.setItem(KEY, JSON.stringify({ version: 2, expiresAt: 10000, step: 6, form }));
  expect(readLocalDraft(1000)).toBeNull();
});
