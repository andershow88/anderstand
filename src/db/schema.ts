// Drizzle-Schema (Quelle der Wahrheit für die SQLite-Datenbank, docs/02 §4).
// Migrationen werden mit `pnpm db:generate` nach src-tauri/migrations erzeugt und beim Start in Rust eingespielt.
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
