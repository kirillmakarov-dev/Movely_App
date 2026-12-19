// @vitest-environment node
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { collect, type Store } from "./collector";
import { referralSource } from "./channels";
import { POST } from "../src/app/api/acquisition/route";

vi.mock("./local-store", () => ({ localStore: async () => {} }));

let db: DatabaseSync;
const url = "https://movely.test/api/acquisition";
const visit = { id: "612e97d1-9733-4769-bff0-6eed79037d86", campaign: "fb-p01", referrer: "instagram" };
beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../drizzle/0000_referral_counts.sql", import.meta.url), "utf8"));
});
afterEach(() => db.close());
const store: Store = async statements => {
  db.exec("BEGIN");
  try {
    for (const stmt of statements) db.prepare(stmt.sql).run(...stmt.values);
    db.exec("COMMIT");
  } catch (error) { db.exec("ROLLBACK"); throw error; }
};
function post(body: unknown, origin = "https://movely.test") {
  return collect(new Request(url, { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body) }), store);
}

test("one tagged opening and one independent survey survive retries and keep forwarded source distinct", async () => {
  const hit = { ...visit, event: "link" };
  const survey = { ...visit, event: "survey", discovery: "personal", entry: "whatsapp" };
  for (const event of [hit, hit, survey, survey]) expect((await post(event)).status).toBe(204);
  const rows = db.prepare("SELECT campaign,referrer,event,total,discovery,entry FROM referral_totals ORDER BY event").all();
  expect(rows).toEqual([
    { campaign: "fb-p01", referrer: "instagram", event: "link", total: 1, discovery: "", entry: "" },
    { campaign: "fb-p01", referrer: "instagram", event: "survey", total: 1, discovery: "personal", entry: "whatsapp" },
  ]);
  await post({ ...hit, id: crypto.randomUUID() });
  expect(db.prepare("SELECT total FROM referral_totals WHERE event='link'").get()?.total).toBe(2);
});
test("each survey question can stand alone, but a skip or malformed answer is never counted", async () => {
  const survey = { ...visit, event: "survey" };
  for (const pair of [{ discovery: "", entry: "" }, { discovery: "other" },
    { discovery: undefined, entry: "facebook" }, { discovery: null, entry: "other" }, { discovery: "", entry: "invalid" }]) {
    expect((await post({ ...survey, ...pair })).status).toBe(400);
  }
  for (const pair of [{ discovery: "search", entry: "" }, { discovery: "", entry: "direct" }]) {
    const answer = { ...survey, id: crypto.randomUUID(), ...pair };
    expect((await post(answer)).status).toBe(204);
    expect((await post(answer)).status).toBe(204);
  }
  expect(db.prepare("SELECT discovery, entry, total FROM referral_totals ORDER BY discovery").all()).toEqual([
    { discovery: "", entry: "direct", total: 1 }, { discovery: "search", entry: "", total: 1 },
  ]);
});

test("invalid sources, large payloads and off-site writes do not enter the report", async () => {
  for (const input of [{ ...visit, event: "link", campaign: "new-channel" }, { ...visit, event: "survey", discovery: "personal", entry: "contact@email.com" }, null]) {
    expect((await post(input)).status).toBe(400);
  }
  expect((await post({ ...visit, event: "link" }, "https://elsewhere.test")).status).toBe(403);
  expect((await post("x".repeat(2048))).status).toBe(413);
  expect(db.prepare("SELECT count(*) as n FROM referral_totals").get()?.n).toBe(0);
});
test("referrer matching does not retain arbitrary URLs or confuse missing referrers with direct visits", () => {
  expect(referralSource("https://l.facebook.com/path?name=private", url)).toBe("facebook");
  expect(referralSource("https://facebook.com.example.org/", url)).toBe("other");
  expect(referralSource("", url)).toBe("unavailable");
});

test("Next validates the browser origin against the inbound host behind a TLS proxy", async () => {
  const request = (origin: string) => new Request("http://localhost:3000/api/acquisition", {
    method: "POST",
    headers: { host: "movely.test", "x-forwarded-proto": "https", origin, "content-type": "application/json" },
    body: JSON.stringify({ ...visit, event: "link" }),
  });
  expect((await POST(request("https://movely.test"))).status).toBe(204);
  expect((await POST(request("https://elsewhere.test"))).status).toBe(403);
});
