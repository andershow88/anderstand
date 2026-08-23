# Anderstand — Plan für die private macOS-App (mit KI-Assistent „Bütti")

> Stand: 2026-08-23 · Status: **Phasen 0–7 umgesetzt am 2026-08-23 – Plan gilt weiter** · Referenz-Codebasis: `/Users/andersonbuettenbender/merkuly-main` (nur lesen)

## Worum es geht

Anderstand ist der private, lokale Nachfolger von Merkuly: eine **macOS-App (DMG)**, die auf deinem
MacBook läuft, deine eigenen API-Keys nutzt und direkt mit den KI-Modellen (OpenAI, Azure OpenAI,
Google Gemini, xAI/Grok, ElevenLabs, fish.audio, Azure Speech, openregister) spricht. Der Assistent heißt
**Bütti**. Es nimmt **alle** Funktionen von Merkuly mit — außer den bankspezifischen Teilen — und
bekommt ein modernes, cleanes Design (Orientierung: shadcn/ui, ccusage).

**Bewusst weggelassen (deine Vorgabe):** Merkur-Privatbank-Bezug, Maskottchen (später), Eigenanwendungen
(DB-Frage/NL2SQL, BauPro/LeasiNet/Datenpool), Plattform & Vision / KI-Strategie, Domain-Glossar,
DB-Fehler, Eigensupport (Hilfe) und Einführung (Onboarding + Schulung), Berechtigungsstruktur
(BIS/AD/Rollen/Mock-Modus).

## Dokumente in diesem Ordner

| Datei | Inhalt |
|---|---|
| `01-analyse-merkuly.md` | Vollständiges Funktionsinventar von Merkuly: was mitkommt, was wegfällt, was sich ändert — mit Quellpfaden für die Portierung |
| `02-architektur-und-stack.md` | Tech-Entscheidung (Empfehlung + Alternativen), Architektur, Datenmodell, Sicherheit (Keychain), Packaging (DMG), Performance |
| `03-design-system.md` | Designrichtung (shadcn/ui, ccusage), App-Shell „cleanes Fenster mit Plus → Sidebar", Screens, Komponenten, Theming, Auswertung |
| `04-umsetzungsplan.md` | Phasen, Meilensteine, Aufgaben mit Akzeptanzkriterien, Teststrategie, Risiken, Kickoff |
| `05-einrichtung-und-apikeys.md` | Entwicklungsumgebung, API-Keys (welche, woher, wohin), Erststart-Assistent, optional Docker |
| `06-claude-md-vorlage.md` | Vorlage für die `CLAUDE.md` des neuen Repos (Arbeitsregeln für unsere gemeinsamen Sessions) |
| `adr/` | Architektur-Entscheidungen (ADR 0001–0011: Stack, Design-Tokens, App-Shell, SQLite, Keychain, Provider, Request-Log/Preise, Chat-Phase, Wissensbasis/RAG, Werkzeuge, Voice/Mail/Register/System) |

## Die wichtigsten Entscheidungen auf einen Blick (Vorschlag — du entscheidest beim Kickoff)

| Thema | Vorschlag | Warum |
|---|---|---|
| App-Technik | **Tauri 2** (Rust-Kern, native WKWebView) + **React 19 / TypeScript** + **Tailwind v4 + shadcn/ui** | Moderner Standard für Desktop-Apps mit Web-UI, kleine DMG (~15–30 MB), nativer macOS-Look, shadcn passt exakt zur Designvorgabe |
| Fachlogik | TypeScript (im Webview), Rust nur als dünne native Schicht (DB, Keychain, Dateien, OCR via macOS Vision) | Eine Sprache für Logik + UI, beste Bibliotheksauswahl, leicht mit KI-Unterstützung zu bauen |
| Datenbank | **SQLite** eingebettet (WAL) + `sqlite-vec` für Embeddings, Migrationen mit Drizzle | Performant, null Setup, keine laufende Docker-Abhängigkeit für eine DMG-App; Postgres/pgvector per Docker nur als optionaler „Power-Modus" |
| API-Keys | **macOS-Schlüsselbund** (Keychain), nie in Dateien | Sicher, nativ, kein Secret-Management nötig |
| Auth/Rollen | Keine (Single-User) — optional App-Sperre mit Touch ID | Deine Vorgabe „ohne Berechtigungsstruktur" |
| Sprache | UI Deutsch, Code/Kommentare Deutsch wie in Merkuly | Kontinuität |
| Verteilung | `tauri build` → `.app` + `.dmg`; Signierung ad hoc (privat) oder Developer-ID + Notarisierung | Keine Gatekeeper-Warnungen bei Developer-ID |

Alternativen (Electron, native SwiftUI, .NET-Sidecar) sind in `02-architektur-und-stack.md` mit Pro/Contra
bewertet — die Entscheidung fällt beim Kickoff, danach gilt sie als gesetzt.

## Empfohlener Start im neuen Terminal (Kickoff am 2026-08-23 erfolgt – Repo liegt in `~/ANDERSTAND`, Planungsdokumente unter `docs/`)

1. `cd ~/ANDERSTAND` und Claude Code dort starten.
2. Kickoff-Prompt (kopieren):

```
Lies docs/README.md, docs/02-architektur-und-stack.md und docs/04-umsetzungsplan.md.
Merkuly liegt als Referenz unter /Users/andersonbuettenbender/merkuly-main (nur lesen, nichts ändern).
Wir bauen Anderstand. Entscheidungen aus README.md gelten, außer ich sage etwas anderes.
Starte mit Phase 0, Schritt 0.1 aus 04-umsetzungsplan.md und frage mich nur bei offenen Produktfragen.
```

3. Beim ersten Schritt legt Claude das Repo an, kopiert `06-claude-md-vorlage.md` als `CLAUDE.md` ins Repo
   und richtet die Toolchain ein (siehe `05-einrichtung-und-apikeys.md`).

## Offene Produktfragen (bitte beim Kickoff beantworten)

1. ~~Akzentfarbe / Stimmung~~ — **entschieden 2026-08-23: Zinc-Basis + Amber** (ADR 0002).
2. Mailassistent: nur `.msg`-Import (wie Merkuly-Alpha) oder echte Postfach-Anbindung (IMAP/Gmail/Outlook)? — **Arbeitsannahme seit 2026-08-23: nur .msg-Import** (ADR 0011); Postfach-Anbindung bleibt offen.
3. Handelsregister (openregister.de, kostet Credits): mitnehmen oder später? — **umgesetzt am 2026-08-23** (ADR 0011), nutzbar sobald ein Key hinterlegt ist.
4. Chat-Inhalte lokal verschlüsselt speichern (wie Merkuly, AES-GCM) oder Klartext reicht (FileVault schützt die Platte)? — **Arbeitsannahme seit 2026-08-23: Klartext + FTS5-Volltextsuche** (ADR 0008); bitte bestätigen, Verschlüsselung würde die Suche kosten.
5. App-Sperre (Touch ID) gewünscht?
6. Soll Bütti eine feste Persönlichkeit (Systemprompt, Tonalität, Begrüßung) bekommen — und wie?
