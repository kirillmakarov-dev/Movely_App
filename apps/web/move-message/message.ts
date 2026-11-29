import type { FormState } from "../src/features/request-flow/request-flow-types";
import type { Locale } from "../src/lib/locale";
import * as hebrew from "../src/features/request-flow/request-flow-data";
import * as english from "../src/localized/en/features/request-flow/request-flow-data";
import * as russian from "../src/localized/ru/features/request-flow/request-flow-data";

const catalogs = { he: hebrew, en: english, ru: russian };
const words = {
  he: {
    apartment: "שלום, אשמח להצעת מחיר למעבר דירה.", small: "שלום, אשמח להצעת מחיר להובלת פריטים.",
    from: "איסוף", to: "מסירה", floor: "קומה", lift: "יש מעלית", stairs: "אין מעלית", liftTooSmall: "המעלית אינה מתאימה לרהיטים",
    rooms: "חדרים", date: "מועד", size: ["אורך", "רוחב", "גובה"], cm: "ס״מ", kg: "ק״ג",
    services: ["פירוק רהיטים", "הרכבת רהיטים", "עזרה באריזה", "חומרי אריזה"],
    carry: "האם המחיר כולל נשיאה במדרגות בקומות שצוינו?", protect: "איזו הגנה כלולה בהובלת הפריטים המיוחדים?",
    assemble: "האם העבודות שבחרתי כלולות במחיר?", access: "אילו מידות של המעלית והפתחים כדאי לבדוק לפני ההובלה?",
    total: "מה כלול במחיר הכולל?"
  },
  en: {
    apartment: "Hello, could you quote for a home move?", small: "Hello, could you quote for moving these items?",
    from: "Pickup", to: "Delivery", floor: "floor", lift: "lift available", stairs: "no lift", liftTooSmall: "lift unsuitable for furniture",
    rooms: "Rooms", date: "Date", size: ["length", "width", "height"], cm: "cm", kg: "kg",
    services: ["Furniture disassembly", "Furniture assembly", "Packing help", "Packing materials"],
    carry: "Does the quote include carrying items on the stairs at the floors listed?", protect: "What protection is included for the special items?",
    assemble: "Are the requested services included in the quote?", access: "Which lift and doorway measurements should I check before the move?",
    total: "What does the total price include?"
  },
  ru: {
    apartment: "Здравствуйте! Сколько будет стоить квартирный переезд?", small: "Здравствуйте! Сколько будет стоить перевозка этих вещей?",
    from: "Забрать", to: "Доставить", floor: "этаж", lift: "есть лифт", stairs: "лифта нет", liftTooSmall: "лифт не подходит для мебели",
    rooms: "Комнат", date: "Дата", size: ["длина", "ширина", "высота"], cm: "см", kg: "кг",
    services: ["Разборка мебели", "Сборка мебели", "Помощь с упаковкой", "Упаковочные материалы"],
    carry: "Входит ли в цену перенос вещей по лестнице на указанных этажах?", protect: "Какая защита предусмотрена для вещей, требующих особого обращения?",
    assemble: "Входят ли выбранные услуги в стоимость?", access: "Какие размеры лифта и дверных проёмов стоит проверить перед перевозкой?",
    total: "Что входит в итоговую стоимость?"
  }
};

type Option = { value: string; label: string };
type Labels = "APARTMENT_INVENTORY_OPTIONS" | "SPECIAL_ITEM_OPTIONS" | "SMALL_MOVE_CATEGORIES";
const clean = (value?: string | null) => value?.replace(/\s+/gu, " ").trim() ?? "";
function nameInLanguage(name: string, type: string, group: Labels, locale: Locale) {
  const label = catalogs[locale][group].find(option => option.value === type)?.label;
  const typed = clean(name);
  if (!typed) return label ?? "";
  const translated = Object.values(catalogs).some(catalog =>
    catalog[group].some(option => option.value === type && option.label === typed));
  return translated && label ? label : typed;
}

function smallItemName(item: FormState["smallMoveItems"][number], locale: Locale) {
  // Preset names saved in a draft have the language used when the user picked them.
  for (const catalog of Object.values(catalogs)) {
    const index = catalog.QUICK_ITEMS.findIndex(p => p.category === item.smallMoveCategory && p.label === clean(item.name));
    if (index >= 0) return catalogs[locale].QUICK_ITEMS[index].label;
  }
  return nameInLanguage(item.name, item.smallMoveCategory, "SMALL_MOVE_CATEGORIES", locale);
}

export function hasMessageDetails(form: FormState) {
  return Boolean(clean(form.pickup.city) || clean(form.destination.city) || form.moveDate || form.specialItems.length ||
    (form.requestType === "SmallMove" ? form.smallMoveItems.length : form.apartmentRooms || form.apartmentInventory.length ||
      form.smallBoxes || form.mediumBoxes || form.largeBoxes));
}

export function buildMoverMessage(form: FormState, locale: Locale): string {
  const t = words[locale], catalog = catalogs[locale];
  const apartment = form.requestType === "ApartmentMove";
  const lines = [apartment ? t.apartment : t.small];
  const places = [form.pickup, form.destination];
  places.forEach((place, i) => {
    const parts = [clean(place.city)];
    if (place.floor != null) parts.push(t.floor + " " + place.floor);
    if (place.hasElevator != null) parts.push(place.hasElevator ? t.lift : t.stairs);
    if (place.hasElevator && place.elevatorFurnitureSuitability === "No") parts.push(t.liftTooSmall);
    if (parts.some(Boolean)) lines.push([i === 0 ? t.from : t.to, ...parts].filter(Boolean).join(" · "));
  });
  if (apartment && form.apartmentRooms) lines.push(t.rooms + " · " + form.apartmentRooms);
  const items: string[] = [];
  type Measures = Partial<Record<"lengthCm" | "widthCm" | "heightCm" | "approximateWeightKg", number | string | null>>;
  function appendItem(label: string, quantity: number, measures?: Measures) {
    if (!label || !Number.isSafeInteger(quantity) || quantity <= 0) return;
    const parts = [label + " × " + quantity];
    for (const [i, field] of (["lengthCm", "widthCm", "heightCm", "approximateWeightKg"] as const).entries()) {
      const value = Number(measures?.[field]);
      if (Number.isFinite(value) && value > 0) parts.push(i === 3 ? value + " " + t.kg : t.size[i] + " " + value + " " + t.cm);
    }
    items.push(parts.join(" · "));
  }
  if (apartment) {
    const boxes = { small: form.smallBoxes, medium: form.mediumBoxes, large: form.largeBoxes };
    for (const option of catalog.BOX_TYPE_OPTIONS) appendItem(option.label, boxes[option.key]);
    for (const item of form.apartmentInventory) appendItem(nameInLanguage(item.name, item.apartmentInventoryType, "APARTMENT_INVENTORY_OPTIONS", locale), item.quantity, item);
  } else {
    for (const item of form.smallMoveItems) appendItem(smallItemName(item, locale), item.quantity, item);
  }
  for (const item of form.specialItems) appendItem(nameInLanguage(item.name, item.specialItemType, "SPECIAL_ITEM_OPTIONS", locale), item.quantity, item.savedMeasurements);
  if (items.length) lines.push("", ...items);
  const requestedServices = apartment ? [form.furnitureDisassembly, form.furnitureAssembly, form.packingAssistance, form.packingMaterials]
    .flatMap((selected, i) => selected ? [t.services[i]] : []) : [];
  if (requestedServices.length) lines.push(requestedServices.join(" · "));
  const labelFor = (options: Option[], value: string | null) => options.find(option => option.value === value)?.label;
  const date = new Date(form.moveDate + "T12:00:00Z");
  if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === form.moveDate) {
    lines.push([t.date, new Intl.DateTimeFormat(locale + "-IL", { dateStyle: "medium", timeZone: "UTC" }).format(date),
      labelFor(catalog.PREFERRED_TIME_OPTIONS, form.preferredTime), labelFor(catalog.DATE_FLEXIBILITY_OPTIONS, form.dateFlexibility)].filter(Boolean).join(" · "));
  }
  const stairs = places.some(place => place.floor != null && place.floor !== 0 &&
    (place.hasElevator === false || (place.hasElevator && place.elevatorFurnitureSuitability === "No")));
  const largeFurniture = apartment ? form.apartmentInventory.length > 0 : form.smallMoveItems.some(item => ["Furniture", "Appliance"].includes(item.smallMoveCategory));
  let question = t.total;
  if (stairs) question = t.carry;
  else if (form.specialItems.length) question = t.protect;
  else if (requestedServices.length) question = t.assemble;
  else if (largeFurniture && places.some(place => place.hasElevator == null || (place.hasElevator && place.elevatorFurnitureSuitability === "Unknown"))) question = t.access;
  lines.push("", question);
  return lines.join("\n");
}
