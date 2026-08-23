CREATE TABLE `mail_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`betreff` text NOT NULL,
	`absender_name` text DEFAULT '' NOT NULL,
	`absender_adresse` text DEFAULT '' NOT NULL,
	`an` text DEFAULT '' NOT NULL,
	`cc` text DEFAULT '' NOT NULL,
	`empfangen_am` integer,
	`prioritaet` text DEFAULT 'normal' NOT NULL,
	`inhalt` text NOT NULL,
	`anhaenge` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'offen' NOT NULL,
	`wichtig` integer DEFAULT false NOT NULL,
	`gelesen` integer DEFAULT false NOT NULL,
	`importiert_am` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_mail_importiert` ON `mail_messages` (`importiert_am`);