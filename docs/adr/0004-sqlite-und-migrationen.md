# ADR 0004 · SQLite, Drizzle-Schema und Migrationen

- **Status:** akzeptiert (Phase 0.4, 2026-08-23)
- **Kontext:** `docs/02` §3/§4: SQLite eingebettet (rusqlite, WAL), Schema und Migrationen mit Drizzle
  (sqlite-proxy-Treiber → Tauri-Command), Datenordner `~/Library/Application Support/Anderstand/`,
  Migrationen beim Start und idempotent (Test).
- **Entscheidungen:**
  - **Schema in TypeScript** (`src/db/schema.ts`, Drizzle `sqliteTable`) ist die Quelle der Wahrheit.
    `pnpm db:generate` (drizzle-kit, `drizzle.config.ts`) erzeugt SQL-Migrationen nach `src-tauri/migrations/`
    (inkl. `meta/_journal.json`, versioniert).
  - **Migrationen laufen in Rust** beim Start (`src-tauri/src/migrationen.rs`): SQL per `include_str!` eingebettet,
    Tracking-Tabelle `migrationen`, je Migration eine Transaktion, Anweisungen an `--> statement-breakpoint`
    getrennt. Neue Migrationen werden in `MIGRATIONEN` eingetragen; der Test `liste_entspricht_journal` prüft die
    Übereinstimmung mit dem drizzle-kit-Journal. Drizzles eigener Migrator (Node-`fs`) ist im Webview nicht nutzbar.
  - **Verbindung** als Tauri-State (`Mutex<rusqlite::Connection>`), rusqlite mit `bundled` (statisches SQLite,
    unabhängig vom System). Pragmas: `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`,
    `busy_timeout=5s`. Datei `anderstand.db`; Debug-Builds nutzen `anderstand-dev.db`, damit Entwicklung die
    echten Daten nicht berührt. Ordner: `data_dir()/Anderstand` (= `~/Library/Application Support/Anderstand`).
  - **Ein Command `db_query(sql, params, method)`** nach dem Drizzle-sqlite-proxy-Protokoll (`run | all |
    values | get`): Zeilen als Arrays in Spaltenreihenfolge, `get` liefert eine Zeile oder `null`, `run` liefert
    `changes`/`last_insert_rowid`. Parameter: null, bool (0/1), number (i64/f64), string; Blobs kommen erst mit
    Dateien/Embeddings. Fehler als deutsche Strings.
  - **TypeScript-Seite:** `createDb(proxy)` (Drizzle) mit austauschbarem Proxy – `tauriProxy` in der App,
    `nodeSqliteProxy` in Tests. Repositories kapseln Tabellen (`SettingsRepository`: get/set/getAll/remove,
    Upsert per `onConflictDoUpdate`). Schlüsselkonvention `namensraum.punkt`, z. B. `darstellung.theme`.
  - **Tests ohne neue Abhängigkeiten:** Vitest nutzt Nodes eingebautes `node:sqlite` (Node ≥ 24) und spielt dieselben
    SQL-Migrationen ein – Schema und Repositories werden gegen echtes SQL geprüft; Rust testet Idempotenz, Proxy-
    Protokoll und Journal-Abgleich.
  - **Theme-Persistenz** liegt jetzt in `settings` (`darstellung.theme`); `localStorage` bleibt nur als Fallback
    für die Browser-Vorschau. Die Auswahl wird in `main.tsx` vor dem ersten Rendern geladen (Top-Level-`await`),
    das Fenster bleibt bis dahin unsichtbar.
  - **Grenzen des Proxys:** `db_query` läuft als `async`-Command auf einem Worker-Thread (blockiert nie
    die UI) und weist Transaktionssteuerung (BEGIN/COMMIT/ROLLBACK/SAVEPOINT) ab – der Mutex serialisiert nur
    einzelne Statements, nebenläufige Drizzle-`transaction()`/`batch()` wären nicht isoliert. Mehr-Statement-
    Abläufe kommen als eigene Rust-Commands. PRAGMA-Zeilen künftiger drizzle-kit-Rebuild-Migrationen laufen vor
    bzw. nach der Migrations-Transaktion (innerhalb wären sie wirkungslos).
- **Konsequenzen / offen:** Schlägt Öffnen/Migrieren beim Start fehl, bricht `setup` mit Fehler ab (Tauri beendet
  die App mit Meldung im Log) – ein Fehlerdialog folgt mit dem System-Screen (7.2). `sqlite-vec` und FTS5 kommen
  mit 4.2 bzw. 1.1. Große Binärdaten gehen nicht über `db_query` (Dateien liegen unter `files/`, docs/02 §3).
