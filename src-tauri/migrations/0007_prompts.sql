CREATE TABLE `prompts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`text` text NOT NULL,
	`kategorie` text DEFAULT 'Allgemein' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_prompts_kategorie` ON `prompts` (`kategorie`,`name`);