CREATE TABLE `request_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`zeitpunkt` integer NOT NULL,
	`feature` text NOT NULL,
	`provider` text NOT NULL,
	`modell` text NOT NULL,
	`erfolg` integer NOT NULL,
	`tokens_eingabe` integer,
	`tokens_ausgabe` integer,
	`tokens_cache` integer,
	`preis_usd` real,
	`dauer_ms` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_request_log_feature_zeitpunkt` ON `request_log` (`feature`,`zeitpunkt`);--> statement-breakpoint
CREATE INDEX `idx_request_log_modell` ON `request_log` (`modell`);