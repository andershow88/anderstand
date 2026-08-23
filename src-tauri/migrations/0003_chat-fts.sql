-- Volltextsuche über Nachrichten (FTS5, external content) + Trigger zur Pflege.
CREATE VIRTUAL TABLE messages_fts USING fts5(
	inhalt,
	content='messages',
	content_rowid='id',
	tokenize='unicode61 remove_diacritics 2'
);--> statement-breakpoint
CREATE TRIGGER messages_fts_einfuegen AFTER INSERT ON messages BEGIN
	INSERT INTO messages_fts (rowid, inhalt) VALUES (new.id, new.inhalt);
END;--> statement-breakpoint
CREATE TRIGGER messages_fts_loeschen AFTER DELETE ON messages BEGIN
	INSERT INTO messages_fts (messages_fts, rowid, inhalt) VALUES ('delete', old.id, old.inhalt);
END;--> statement-breakpoint
CREATE TRIGGER messages_fts_aendern AFTER UPDATE OF inhalt ON messages BEGIN
	INSERT INTO messages_fts (messages_fts, rowid, inhalt) VALUES ('delete', old.id, old.inhalt);
	INSERT INTO messages_fts (rowid, inhalt) VALUES (new.id, new.inhalt);
END;
