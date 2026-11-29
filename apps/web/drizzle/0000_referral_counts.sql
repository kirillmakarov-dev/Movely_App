CREATE TABLE `referral_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `referral_receipts_expiry` ON `referral_receipts` (`expires`);--> statement-breakpoint
CREATE TABLE `referral_totals` (
	`day` text NOT NULL,
	`campaign` text NOT NULL,
	`event` text NOT NULL,
	`referrer` text NOT NULL,
	`discovery` text NOT NULL,
	`entry` text NOT NULL,
	`total` integer NOT NULL,
	PRIMARY KEY(`day`, `campaign`, `event`, `referrer`, `discovery`, `entry`)
);
