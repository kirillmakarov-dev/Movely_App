import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Statement } from "./collector";
import type { DatabaseSync } from "node:sqlite";

let database: DatabaseSync | undefined;

// The Sites Worker supplies D1. The standalone Next server uses its own SQLite file.
export async function localStore(statements: Statement[]) {
  if (!database) {
    const dir = process.env.MOVELY_REFERRAL_DATA_DIR || join(process.cwd(), ".movely-data");
    mkdirSync(dir, { recursive: true });
    const sqlite = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
    const db = new sqlite.DatabaseSync(join(dir, "referrals.sqlite"));
    try {
      db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS applied_referral_migrations (name TEXT PRIMARY KEY); BEGIN IMMEDIATE");
      const migrations = join(process.cwd(), "drizzle");
      for (const file of readdirSync(migrations).filter(name => name.endsWith(".sql")).sort()) {
        if (db.prepare("SELECT 1 FROM applied_referral_migrations WHERE name=?").get(file)) continue;
        db.exec(readFileSync(join(migrations, file), "utf8"));
        db.prepare("INSERT INTO applied_referral_migrations VALUES (?)").run(file);
      }
      db.exec("COMMIT");
      database = db;
    } catch (error) { db.close(); throw error; }
  }
  database.exec("BEGIN IMMEDIATE");
  try {
    for (const stmt of statements) database.prepare(stmt.sql).run(...stmt.values);
    database.exec("COMMIT");
  } catch (error) { database.exec("ROLLBACK"); throw error; }
}
