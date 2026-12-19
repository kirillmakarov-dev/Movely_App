import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const host = process.argv[2]?.trim().toLowerCase();
if (!host || host.length > 253 || (host !== "localhost" &&
  !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host))) {
  throw new Error("Use a plain hostname, e.g. node infra/init.mjs move.example.org");
}
const secret = () => randomBytes(32).toString("hex");
const file = new URL(".env", import.meta.url);
writeFileSync(file, [
  "MOVELY_DOMAIN=" + host,
  "POSTGRES_PASSWORD=" + secret(),
  "WEB_DB_PASSWORD=" + secret(),
  "MIGRATION_PASSWORD=" + secret(),
  "SESSION_PEPPER=" + secret(),
  "OTP_PEPPER=" + secret(),
  "GOOGLE_CLIENT_ID=",
  "FACEBOOK_PAGE=",
  "FACEBOOK_ENABLED=false",
  "FACEBOOK_APP_ID=",
  "FACEBOOK_APP_SECRET=",
  "FACEBOOK_GRAPH_VERSION=",
  "SMS_MODE=Disabled",
  "TWILIO_ACCOUNT_SID=",
  "TWILIO_API_KEY_SID=",
  "TWILIO_API_KEY_SECRET=",
  "TWILIO_MESSAGING_SERVICE_SID=",
  "",
].join("\n"), { flag: "wx", mode: 0o600 });
console.log("Created infra/.env for " + host + ". Store a separate private backup.");
