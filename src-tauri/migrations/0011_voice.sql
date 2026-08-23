CREATE TABLE `soundtracks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`voice_id` integer NOT NULL,
	`pfad` text NOT NULL,
	`lautstaerke` integer DEFAULT 30 NOT NULL,
	`start_modus` text DEFAULT 'stimme' NOT NULL,
	`erstellt_am` integer NOT NULL,
	FOREIGN KEY (`voice_id`) REFERENCES `voices`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `soundtracks_voice_id_unique` ON `soundtracks` (`voice_id`);--> statement-breakpoint
CREATE TABLE `voices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`provider` text NOT NULL,
	`externe_voice_id` text NOT NULL,
	`ist_system` integer DEFAULT false NOT NULL,
	`sample_pfad` text,
	`erstellt_am` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_voices_provider` ON `voices` (`provider`,`name`);