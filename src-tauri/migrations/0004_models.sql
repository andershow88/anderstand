CREATE TABLE `models` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`typ` text NOT NULL,
	`provider` text NOT NULL,
	`technischer_name` text NOT NULL,
	`anzeigename` text NOT NULL,
	`reihenfolge` integer DEFAULT 0 NOT NULL,
	`aktiv` integer DEFAULT true NOT NULL,
	`websuche` integer DEFAULT false NOT NULL,
	`vision` integer DEFAULT false NOT NULL,
	`max_eingabebilder` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_models_typ_reihenfolge` ON `models` (`typ`,`reihenfolge`);