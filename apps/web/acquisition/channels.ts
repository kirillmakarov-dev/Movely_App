export const campaigns = {
  "fb-p01": "facebook", "ig-p01": "instagram", "wa-p01": "whatsapp",
  "tg-p01": "telegram", "other-p01": "other",
} as const;

export function campaignCode(value: unknown): string {
  return typeof value === "string" && Object.hasOwn(campaigns, value) ? value : "unassigned";
}

export const answers = ["facebook", "instagram", "whatsapp", "telegram", "search", "personal", "direct", "other"] as const;
export type Answer = (typeof answers)[number];
export const referrers = ["facebook", "instagram", "whatsapp", "telegram", "search", "other", "unavailable"] as const;

export function referralSource(referrer: string, origin: string): typeof referrers[number] {
  if (!referrer) return "unavailable";
  try {
    const url = new URL(referrer);
    if (url.origin === origin || !["https:", "http:"].includes(url.protocol)) return "unavailable";
    const host = url.hostname.toLowerCase();
    const matches = (name: string) => host === name || host.endsWith("." + name);
    if (matches("facebook.com") || matches("fb.com")) return "facebook";
    if (matches("instagram.com")) return "instagram";
    if (matches("whatsapp.com") || matches("wa.me")) return "whatsapp";
    if (matches("t.me") || matches("telegram.org")) return "telegram";
    if (["google.com", "google.co.il", "bing.com", "duckduckgo.com", "yandex.ru", "yandex.com"].some(matches)) return "search";
    return "other";
  } catch { return "unavailable"; }
}
