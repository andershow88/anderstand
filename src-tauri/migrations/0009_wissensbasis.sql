CREATE TABLE `chunks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`document_id` integer NOT NULL,
	`chunk_index` integer NOT NULL,
	`seite_von` integer,
	`inhalt` text NOT NULL,
	`text_laenge` integer DEFAULT 0 NOT NULL,
	`embedding` text NOT NULL,
	`erstellt_am` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chunks_document` ON `chunks` (`document_id`,`chunk_index`);--> statement-breakpoint
CREATE TABLE `documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`dateiname` text NOT NULL,
	`mime` text,
	`groesse_bytes` integer DEFAULT 0 NOT NULL,
	`seiten` integer,
	`beschreibung` text,
	`aktiv` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'neu' NOT NULL,
	`status_meldung` text,
	`chunk_anzahl` integer DEFAULT 0 NOT NULL,
	`embedding_modell` text,
	`pfad` text NOT NULL,
	`hochgeladen_am` integer NOT NULL,
	`indiziert_am` integer
);
--> statement-breakpoint
CREATE INDEX `idx_documents_aktiv_hochgeladen` ON `documents` (`aktiv`,`hochgeladen_am`);--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`typ` text NOT NULL,
	`status` text DEFAULT 'laeuft' NOT NULL,
	`fortschritt` integer DEFAULT 0 NOT NULL,
	`meldung` text,
	`kontext` text,
	`erstellt_am` integer NOT NULL,
	`aktualisiert_am` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_jobs_status_erstellt` ON `jobs` (`status`,`erstellt_am`);--> statement-breakpoint
ALTER TABLE `sessions` ADD `letzte_dok_ids` text;