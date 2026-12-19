import { answers, campaignCode, referrers } from "./channels";

type SqlValue = string | number;
export type Statement = { sql: string; values: SqlValue[] };
export type Store = (statements: Statement[]) => Promise<void>;

export async function collect(request: Request, store: Store, origin = new URL(request.url).origin) {
  const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });
  if (request.method !== "POST") return reply(405);
  if (request.headers.get("origin") !== origin) return reply(403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(415);
  const body = request.body?.getReader();
  if (!body) return reply(400);
  let size = 0;
  let raw = "";
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const part = await body.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 1024) { await body.cancel(); return reply(413); }
      raw += decoder.decode(part.value, { stream: true });
    }
    raw += decoder.decode();
  } catch { return reply(400); }
  let input;
  try { input = JSON.parse(raw); } catch { return reply(400); }
  if (!input || typeof input !== "object") return reply(400);
  const { id, campaign, event, referrer, discovery, entry } = input;
  if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return reply(400);
  if (!referrers.includes(referrer) || campaign !== campaignCode(campaign)) return reply(400);
  if (event === "link") {
    if (campaign === "unassigned" || discovery !== undefined || entry !== undefined) return reply(400);
  } else if (event !== "survey" || (discovery === "" && entry === "") ||
    (discovery !== "" && !answers.includes(discovery)) || (entry !== "" && !answers.includes(entry))) {
    return reply(400);
  }
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  try {
    // A single transaction makes retries safe, including concurrent requests.
    await store([
      { sql: "DELETE FROM referral_receipts WHERE expires <= ?", values: [now] },
      { sql: "INSERT OR IGNORE INTO referral_receipts (id,expires) VALUES (?,?)", values: [event + "/" + id, now + 86400000] },
      { sql: `INSERT INTO referral_totals(day,campaign,event,referrer,discovery,entry,total)
              SELECT ?,?,?,?,?,?,1 WHERE changes() = 1
              ON CONFLICT(day,campaign,event,referrer,discovery,entry) DO UPDATE SET total=total+1`,
        values: [day, campaign, event, referrer, discovery ?? "", entry ?? ""] },
    ]);
    return reply(204);
  } catch { return reply(503); }
}
