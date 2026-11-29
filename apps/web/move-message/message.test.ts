import { describe, expect, it } from "vitest";
import { addSmallMoveItem, makeFormState } from "../src/features/request-flow/request-form-model";
import { buildMoverMessage, hasMessageDetails } from "./message";
import * as russian from "../src/localized/ru/features/request-flow/request-flow-data";

describe("customer request summaries", () => {
  it("translates a Russian preset into Hebrew and keeps private fields out of every output language", () => {
    const form = makeFormState();
    form.requestType = "SmallMove";
    expect(hasMessageDetails(form)).toBe(false);
    form.pickup = { ...form.pickup, city: "Haifa", exactAddress: "STREET-SECRET", floor: 3, hasElevator: false, stairsInfo: "CODE-SECRET", truckAccessInfo: "PHONE-SECRET" };
    form.customerComment = "COMMENT-SECRET";
    form.pendingPhotos = [{ id: "1", name: "PHOTO-SECRET", sizeLabel: "1MB" }];
    form.budgetBand = "From3000To5000";
    form.smallMoveItems = addSmallMoveItem([], "item", russian.QUICK_ITEMS[0]);
    form.smallMoveItems[0].description = "NOTE-SECRET";
    form.smallMoveItems[0].lengthCm = "190";
    expect(hasMessageDetails(form)).toBe(true);
    const he = buildMoverMessage(form, "he");
    expect(he).toContain("ספה × 1");
    expect(he).toContain("אורך 190 ס״מ");
    expect(he).toContain("במדרגות");
    expect(buildMoverMessage(form, "en")).toContain("Sofa × 1");
    for (const lang of ["he", "en", "ru"] as const) {
      const message = buildMoverMessage(form, lang);
      expect(message.split("\n")[0]).toEqual({ he: "הובלת פריטים", en: "Small move", ru: "Перевозка отдельных вещей" }[lang]);
      expect(message).toContain("Haifa");
      expect(message).not.toMatch(/SECRET|3000|5000|₪/);
    }
  });
  it("includes only the active move type and preserves user-written item names and calendar dates", () => {
    const form = makeFormState();
    form.requestType = "ApartmentMove"; form.apartmentRooms = 2; form.mediumBoxes = 8;
    form.smallMoveItems = addSmallMoveItem([], "old", { category: "Other", label: "Hidden old type" });
    form.apartmentInventory = [{ id: "1", apartmentInventoryType: "Custom", name: "Cello stand", quantity: 2, description: "", lengthCm: "", widthCm: "", heightCm: "", approximateWeightKg: "" }];
    form.specialItems = [{ id: "2", specialItemType: "Piano", name: "", quantity: 1, description: "", savedMeasurements: { lengthCm: null, widthCm: null, heightCm: null, approximateWeightKg: 180 } }];
    form.furnitureAssembly = true; form.moveDate = "2027-01-02";
    const message = buildMoverMessage(form, "en");
    expect(message).toContain("Cello stand × 2");
    expect(message).toMatch(/Piano × 1 · 180 kg/i);
    expect(message).toMatch(/boxes × 8/i);
    expect(message).toContain("Furniture assembly");
    expect(message).toContain("2027");
    expect(message).toContain("protection");
    expect(message).not.toContain("Hidden old type");
  });
});
