CREATE TABLE `bilder` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`prompt` text NOT NULL,
	`provider` text NOT NULL,
	`modell` text NOT NULL,
	`pfad` text NOT NULL,
	`art` text DEFAULT 'generiert' NOT NULL,
	`erstellt_am` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_bilder_erstellt` ON `bilder` (`erstellt_am`);