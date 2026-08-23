CREATE TABLE `suggestions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`bereich` text NOT NULL,
	`text` text NOT NULL,
	`reihenfolge` integer DEFAULT 0 NOT NULL,
	`aktiv` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_suggestions_bereich` ON `suggestions` (`bereich`,`reihenfolge`);