CREATE TABLE `attachments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`message_id` integer NOT NULL,
	`dateiname` text NOT NULL,
	`mime` text NOT NULL,
	`groesse_bytes` integer NOT NULL,
	`pfad` text NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_attachments_message` ON `attachments` (`message_id`);--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`rolle` text NOT NULL,
	`inhalt` text NOT NULL,
	`modell` text,
	`provider` text,
	`tokens_eingabe` integer,
	`tokens_ausgabe` integer,
	`tokens_cache` integer,
	`preis_usd` real,
	`quellen` text,
	`erstellt_am` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_messages_session_erstellt` ON `messages` (`session_id`,`erstellt_am`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kanal` text NOT NULL,
	`titel` text NOT NULL,
	`erstellt_am` integer NOT NULL,
	`aktualisiert_am` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_sessions_kanal_aktualisiert` ON `sessions` (`kanal`,`aktualisiert_am`);