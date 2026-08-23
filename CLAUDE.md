# Anderstand — Arbeitsregeln

## Projekt

- Private macOS-App (Tauri 2 + React 19/TypeScript + Tailwind v4 + shadcn/ui, SQLite via Rust, Keys im Keychain).
- KI-Assistent heißt **Bütti**; App heißt **Anderstand**. UI-Sprache Deutsch; Code-Kommentare und Tests auf Deutsch.
- Referenz-Codebasis (nur lesen, nie ändern): /Users/andersonbuettenbender/merkuly-main
- Plan: `docs/` — `docs/04-umsetzungsplan.md` ist die verbindliche Aufgabenliste, `docs/02-architektur-und-stack.md` die Architektur, `docs/03-design-system.md` das Design. Entscheidungen: `docs/adr/`.

## Git

- Branches: `main` (stabil) + `feature/<phase>-<thema>`. Commits Conventional Commits auf Deutsch: `feat(chat): …`
- Nicht committen/pushen ohne Aufforderung. Keine destruktiven Git-Befehle.
- Nie committen: `.env.local`, Datenordner, Keys, große Medien (Musik, Samples) — `.gitignore` pflegen.

## Implementierung

- Architektur aus docs/02: UI → App-Services → `core/` (UI-frei) → Rust-Commands. Keine Fachlogik in Komponenten.
- Keys nur über Keychain-Commands; niemals in DB, Dateien, Logs oder Tests.
- Keine neuen Abhängigkeiten ohne Rückfrage; shadcn-Komponenten per CLI hinzufügen, nicht handkopieren.
- Datenbank: Schema nur in `src/db/schema.ts` ändern → `pnpm db:generate` → neue Migration in `src-tauri/src/migrationen.rs` eintragen (Test `liste_entspricht_journal` prüft das). Repositories unter `src/db/repositories/`, Tests gegen `node:sqlite` (siehe ADR 0004).
- Produktregeln nicht erfinden — offene Fragen kurz stellen (siehe `docs/README.md` „Offene Produktfragen").
- Fehlermeldungen verständlich auf Deutsch; lange Jobs asynchron mit Fortschritt.

## Qualitäts-Gates (nach jeder Aufgabe)

- `pnpm typecheck` · `pnpm lint` · `pnpm format:check` · `pnpm test` (Vitest) · `pnpm rust:fmt` · `pnpm rust:clippy` · `pnpm rust:test` — alles zusammen: `pnpm check`
- Bei Phasenende zusätzlich `pnpm tauri build --bundles app,dmg`.
- Tests gegen Fakes, keine echten API-Aufrufe. Tests nicht abschwächen, um Fehler zu verstecken.

## Design

- shadcn-Preset `radix-vega` (Nachfolger von „new-york", ADR 0002), Zinc-Basis, Akzent Amber; 8-px-Raster; Light/Dark; nativer macOS-Look (Overlay-Titlebar, Vibrancy).
- Auswertung im ccusage-Stil (dichte Tabellen, Summen, Drill-down, Charts).
