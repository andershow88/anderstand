// Drizzle-Schema (Quelle der Wahrheit für die SQLite-Datenbank, docs/02 §4).
// Migrationen werden mit `pnpm db:generate` nach src-tauri/migrations erzeugt und beim Start in Rust eingespielt.
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Key/Value-Einstellungen (Theme, Standardmodell, Retention, Sidebar-Module, Bütti-Persona …). */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export type SettingRow = typeof settings.$inferSelect;

/** Protokoll jeder KI-/Voice-/Register-Anfrage (docs/02 §4) – bewusst ohne Inhalte. */
export const requestLog = sqliteTable(
  "request_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    zeitpunkt: integer("zeitpunkt", { mode: "timestamp_ms" }).notNull(),
    /** Funktionsbereich (chat, witz, dokument, url, bild, websuche, wissensbasis, mail, voice, register). */
    feature: text("feature").notNull(),
    provider: text("provider").notNull(),
    modell: text("modell").notNull(),
    erfolg: integer("erfolg", { mode: "boolean" }).notNull(),
    tokensEingabe: integer("tokens_eingabe"),
    tokensAusgabe: integer("tokens_ausgabe"),
    tokensCache: integer("tokens_cache"),
    preisUsd: real("preis_usd"),
    dauerMs: integer("dauer_ms").notNull(),
  },
  (tabelle) => [
    index("idx_request_log_feature_zeitpunkt").on(tabelle.feature, tabelle.zeitpunkt),
    index("idx_request_log_modell").on(tabelle.modell),
  ],
);

export type RequestLogRow = typeof requestLog.$inferSelect;
export type RequestLogEintrag = typeof requestLog.$inferInsert;

/** Chat-Verläufe je Kanal (docs/02 §4). */
export const sessions = sqliteTable(
  "sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Kanal: chat, witz, dokument, url, wissensbasis. */
    kanal: text("kanal").notNull(),
    titel: text("titel").notNull(),
    erstelltAm: integer("erstellt_am", { mode: "timestamp_ms" }).notNull(),
    /** Zeitpunkt der letzten Nachricht – Sortier-/Gruppierungsgrundlage der Sidebar. */
    aktualisiertAm: integer("aktualisiert_am", { mode: "timestamp_ms" }).notNull(),
    /** Wissensbasis (4.3): Dokument-Ids der letzten Antwort als JSON-Array (Folgefrage-Boost). */
    letzteDokIds: text("letzte_dok_ids"),
  },
  (t) => [index("idx_sessions_kanal_aktualisiert").on(t.kanal, t.aktualisiertAm)],
);

/** Nachrichten einer Session; Kosten/Tokens aus dem fertig-Ereignis des Providers. */
export const messages = sqliteTable(
  "messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    rolle: text("rolle").notNull(),
    inhalt: text("inhalt").notNull(),
    modell: text("modell"),
    provider: text("provider"),
    tokensEingabe: integer("tokens_eingabe"),
    tokensAusgabe: integer("tokens_ausgabe"),
    tokensCache: integer("tokens_cache"),
    preisUsd: real("preis_usd"),
    /** Quellen (Websuche/RAG) als JSON-Array [{titel, url}] – leer bei normalen Antworten. */
    quellen: text("quellen"),
    erstelltAm: integer("erstellt_am", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_messages_session_erstellt").on(t.sessionId, t.erstelltAm)],
);

/** Datei-Anhänge einer Nachricht (Bilder/Dokumente); Datei liegt unter files/, hier nur Metadaten. */
export const attachments = sqliteTable(
  "attachments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    messageId: integer("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    dateiname: text("dateiname").notNull(),
    mime: text("mime").notNull(),
    groesseBytes: integer("groesse_bytes").notNull(),
    /** Relativer Pfad unterhalb des Datenordners (z. B. files/2026/08/abc.png). */
    pfad: text("pfad").notNull(),
  },
  (t) => [index("idx_attachments_message").on(t.messageId)],
);

export type SessionRow = typeof sessions.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type AttachmentRow = typeof attachments.$inferSelect;

/** Verwaltete KI-Modelle (docs/02 §4): Nutzer pflegt, welche Modelle wo auftauchen. */
export const models = sqliteTable(
  "models",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** text | bild | embedding */
    typ: text("typ").notNull(),
    provider: text("provider").notNull(),
    technischerName: text("technischer_name").notNull(),
    anzeigename: text("anzeigename").notNull(),
    reihenfolge: integer("reihenfolge").notNull().default(0),
    aktiv: integer("aktiv", { mode: "boolean" }).notNull().default(true),
    websuche: integer("websuche", { mode: "boolean" }).notNull().default(false),
    vision: integer("vision", { mode: "boolean" }).notNull().default(false),
    maxEingabebilder: integer("max_eingabebilder").notNull().default(0),
  },
  (t) => [index("idx_models_typ_reihenfolge").on(t.typ, t.reihenfolge)],
);

export type ModelRow = typeof models.$inferSelect;
export type ModelEintrag = typeof models.$inferInsert;

/** Vorschlags-Chips je Bereich (docs/02 §4, Merkulys AdminParameter-Muster). */
export const suggestions = sqliteTable(
  "suggestions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Bereich = Ziel der Start-Eingabekarte (chat, url, bild, …). */
    bereich: text("bereich").notNull(),
    text: text("text").notNull(),
    reihenfolge: integer("reihenfolge").notNull().default(0),
    aktiv: integer("aktiv", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [index("idx_suggestions_bereich").on(t.bereich, t.reihenfolge)],
);

export type SuggestionRow = typeof suggestions.$inferSelect;

/** Prompt-Vorlagen (docs/02 §4): Name, Text mit {Platzhaltern}, Kategorie. */
export const prompts = sqliteTable(
  "prompts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    inhalt: text("text").notNull(),
    kategorie: text("kategorie").notNull().default("Allgemein"),
  },
  (t) => [index("idx_prompts_kategorie").on(t.kategorie, t.name)],
);

export type PromptRow = typeof prompts.$inferSelect;

/** Bildstudio-Galerie (3.2): erzeugte/bearbeitete Bilder; Datei liegt unter files/, hier Metadaten. */
export const bilder = sqliteTable(
  "bilder",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    prompt: text("prompt").notNull(),
    provider: text("provider").notNull(),
    modell: text("modell").notNull(),
    pfad: text("pfad").notNull(),
    /** generiert | bearbeitet */
    art: text("art").notNull().default("generiert"),
    erstelltAm: integer("erstellt_am", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_bilder_erstellt").on(t.erstelltAm)],
);

export type BildRow = typeof bilder.$inferSelect;

/** Wissensbasis-Dokumente (4.1) – Originaldatei liegt unter files/, hier nur Metadaten. */
export const documents = sqliteTable(
  "documents",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    dateiname: text("dateiname").notNull(),
    mime: text("mime"),
    groesseBytes: integer("groesse_bytes").notNull().default(0),
    seiten: integer("seiten"),
    beschreibung: text("beschreibung"),
    aktiv: integer("aktiv", { mode: "boolean" }).notNull().default(true),
    /** neu | indiziert | fehler */
    status: text("status").notNull().default("neu"),
    statusMeldung: text("status_meldung"),
    chunkAnzahl: integer("chunk_anzahl").notNull().default(0),
    embeddingModell: text("embedding_modell"),
    /** Relativpfad der Originaldatei unter files/ (Reindex, Aufräumen beim Löschen). */
    pfad: text("pfad").notNull(),
    hochgeladenAm: integer("hochgeladen_am", { mode: "timestamp_ms" }).notNull(),
    indiziertAm: integer("indiziert_am", { mode: "timestamp_ms" }),
  },
  (t) => [index("idx_documents_aktiv_hochgeladen").on(t.aktiv, t.hochgeladenAm)],
);

export type DocumentRow = typeof documents.$inferSelect;

/** Wissensbasis-Chunks (4.2): Embedding als JSON-Array-Text – sqlite-vec liest TEXT direkt (ADR 0009). */
export const chunks = sqliteTable(
  "chunks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    documentId: integer("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    /** Geschätzte PDF-Startseite (linear über die Textposition, Merkuly-Muster). */
    seiteVon: integer("seite_von"),
    inhalt: text("inhalt").notNull(),
    textLaenge: integer("text_laenge").notNull().default(0),
    embedding: text("embedding").notNull(),
    erstelltAm: integer("erstellt_am", { mode: "timestamp_ms" }).notNull(),
  },
  // UNIQUE: ein zweiter, nebenläufiger Index-Lauf scheitert hart statt still zu mischen
  (t) => [uniqueIndex("idx_chunks_document").on(t.documentId, t.chunkIndex)],
);

export type ChunkRow = typeof chunks.$inferSelect;

/** Hintergrund-Jobs (docs/02 §4): sichtbar und abbrechbar (4.1). */
export const jobs = sqliteTable(
  "jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** z. B. wissensbasis-index */
    typ: text("typ").notNull(),
    /** laeuft | fertig | fehler | abgebrochen */
    status: text("status").notNull().default("laeuft"),
    /** 0–100 */
    fortschritt: integer("fortschritt").notNull().default(0),
    meldung: text("meldung"),
    /** Freier Bezug, z. B. die Dokument-Id als Text. */
    kontext: text("kontext"),
    erstelltAm: integer("erstellt_am", { mode: "timestamp_ms" }).notNull(),
    aktualisiertAm: integer("aktualisiert_am", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_jobs_status_erstellt").on(t.status, t.erstelltAm)],
);

export type JobRow = typeof jobs.$inferSelect;

/** Stimmen fürs Vorlesen/Voicestudio (6.1/6.3): System-Stimmen + geklonte, Sample unter files/. */
export const voices = sqliteTable(
  "voices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    /** azure-speech | elevenlabs | fishaudio */
    provider: text("provider").notNull(),
    /** Azure-Stimmname, ElevenLabs voice_id oder fish.audio Modell-Id. */
    externeVoiceId: text("externe_voice_id").notNull(),
    istSystem: integer("ist_system", { mode: "boolean" }).notNull().default(false),
    /** Relativpfad des Klon-Samples unter files/ (für „Kopieren" zu anderem Anbieter). */
    samplePfad: text("sample_pfad"),
    erstelltAm: integer("erstellt_am", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_voices_provider").on(t.provider, t.name)],
);

export type VoiceRow = typeof voices.$inferSelect;

/** Hintergrundmusik je Stimme (6.4): Datei unter files/, Lautstärke, Startmodus. */
export const soundtracks = sqliteTable("soundtracks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  voiceId: integer("voice_id")
    .notNull()
    .unique()
    .references(() => voices.id, { onDelete: "cascade" }),
  pfad: text("pfad").notNull(),
  /** 0–100 Prozent. */
  lautstaerke: integer("lautstaerke").notNull().default(30),
  /** stimme | klick */
  startModus: text("start_modus").notNull().default("stimme"),
  erstelltAm: integer("erstellt_am", { mode: "timestamp_ms" }).notNull(),
});

export type SoundtrackRow = typeof soundtracks.$inferSelect;

/** Mailassistent (6.5): importierte .msg-Mails – Metadaten + Text, Anhänge nur als Metadaten. */
export const mailMessages = sqliteTable(
  "mail_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    betreff: text("betreff").notNull(),
    absenderName: text("absender_name").notNull().default(""),
    absenderAdresse: text("absender_adresse").notNull().default(""),
    an: text("an").notNull().default(""),
    cc: text("cc").notNull().default(""),
    empfangenAm: integer("empfangen_am", { mode: "timestamp_ms" }),
    /** hoch | normal | niedrig */
    prioritaet: text("prioritaet").notNull().default("normal"),
    inhalt: text("inhalt").notNull(),
    /** JSON-Array [{name, groesseBytes}] – Anhang-Inhalte werden nie importiert. */
    anhaenge: text("anhaenge").notNull().default("[]"),
    /** offen | erledigt */
    status: text("status").notNull().default("offen"),
    wichtig: integer("wichtig", { mode: "boolean" }).notNull().default(false),
    gelesen: integer("gelesen", { mode: "boolean" }).notNull().default(false),
    importiertAm: integer("importiert_am", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("idx_mail_importiert").on(t.importiertAm)],
);

export type MailRow = typeof mailMessages.$inferSelect;
