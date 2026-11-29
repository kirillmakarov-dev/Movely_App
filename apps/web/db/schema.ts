import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const referralTotals = sqliteTable("referral_totals", {
  day: text().notNull(),
  campaign: text().notNull(),
  event: text().notNull(),
  referrer: text().notNull(),
  discovery: text().notNull(),
  entry: text().notNull(),
  total: integer().notNull(),
}, table => [primaryKey({ columns: [table.day, table.campaign, table.event, table.referrer, table.discovery, table.entry] })]);

export const referralReceipts = sqliteTable("referral_receipts", {
  id: text().primaryKey(),
  expires: integer().notNull(),
}, table => [index("referral_receipts_expiry").on(table.expires)]);
