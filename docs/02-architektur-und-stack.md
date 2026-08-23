# 02 · Architektur & Technologie-Stack

## 1. Ziel und Rahmen

- Private macOS-App für **ein** MacBook (Apple Silicon), verteilt als **DMG**, läuft komplett lokal.
- Alle KI-Aufrufe gehen direkt von der App an die Anbieter-APIs (eigene Keys). Kein Server, keine Cloud von uns.
- Single-User: keine Anmeldung, keine Rollen. Optional App-Sperre per Touch ID.
- „State of the art" heißt hier: moderner Desktop-Stack, nativer Look, kleine Binärgröße, schnelle UI, sichere Key-Ablage, saubere Updates.

## 2. Entscheidung: Stack (Empfehlung A) und Alternativen

### Empfehlung A — Tauri 2 + React/TypeScript + shadcn/ui (empfohlen)

| Schicht | Technik | Anmerkung |
|---|---|---|
| App-Hülle | **Tauri 2** (Rust), native **WKWebView** | ~10–30 MB App, echter macOS-Look (Traffic-Lights, Vibrancy-Sidebar, Menüleiste, Shortcuts), Plugins für FS, Dialog, HTTP, Notification, Updater, Shell |
| UI | **React 19 + TypeScript**, **Vite**, **Tailwind CSS v4**, **shadcn/ui** (Stil „new-york", Sidebar-Block, Charts), lucide-Icons, Motion (framer-motion) sparsam | shadcn ist die explizite Designvorgabe; Komponenten liegen im Repo (anpassbar, KI-freundlich) |
| State/Daten im UI | TanStack Query (Server-State: DB/Provider-Aufrufe), Zustand (UI-State), TanStack Router (Screens), TanStack Table (Tabellen), react-markdown + shiki (Markdown/Code), sonner (Toasts), cmdk (⌘K) | bewährte, leichtgewichtige Bausteine |
| Fachlogik | **TypeScript-Module im Webview** („core"): Provider-Adapter, Chat-Orchestrierung, RAG-Pipeline, Dokumenttext, Werkzeuge, Voice, Auswertung | eine Sprache für Logik + UI; Merkulys C#-Services sind die Vorlage |
| Native Schicht (Rust) | Tauri-Commands: **SQLite** (rusqlite, WAL) + **sqlite-vec**, **Keychain** (`keyring`), Dateisystem, **OCR via macOS Vision** (kleiner Swift/objc2-Helfer), Screen-Capture-Permission, Fenster/Vibrancy | bewusst dünn; alles, was Web nicht kann oder native besser kann |
| HTTP zu Anbietern | `@tauri-apps/plugin-http` (umgeht CORS, nutzt System-Proxy); SDKs mit injizierbarem `fetch` (openai, @google/genai, elevenlabs) oder schlanke eigene REST-Clients wie in Merkuly | Streaming (SSE) im Webview verarbeiten |
| Datenbank | **SQLite** (Datei in `~/Library/Application Support/Anderstand/anderstand.db`), Schema + Migrationen mit **Drizzle** (sqlite-proxy-Treiber → Tauri-Command) | typisiertes Schema in TS, Migrationen beim Start, Backup = Datei kopieren |
| Tests | Vitest (Fachlogik, Provider gegen Fakes), Rust-Tests (Commands), Playwright/WebdriverIO für Smoke-E2E (optional), `cargo tauri build` im CI (GitHub Actions macOS-Runner) | wie bei Merkuly: Logik gegen Fakes, keine echten API-Aufrufe |
| Packaging | `cargo tauri build` → `.app` + `.dmg`; Code-Signing ad hoc (privat) oder Developer-ID + Notarisierung; Updater-Plugin optional (GitHub Releases) | |

**Warum A:** passt exakt zur Designvorgabe (shadcn), modern und schlank, nativer macOS-Komfort, eine
Logiksprache, starkes npm-Ökosystem für PDF/DOCX/MSG/Audio, sichere Keys im Keychain.

### Alternative B — Electron + React/shadcn + Node (alles TypeScript)
Pro: kein Rust, Node-APIs direkt (better-sqlite3, native Module), riesiges Ökosystem, sehr viele KI-Desktop-Apps nutzen es.
Contra: ~150–200 MB App, höherer RAM-Verbrauch, weniger „nativ". Fallback, falls Rust stört — das React-Frontend ist 1:1 übertragbar.

### Alternative C — Native SwiftUI (Swift 6, SwiftData)
Pro: maximal nativ, Apple-Frameworks gratis (PDFKit, Vision-OCR, Speech, AVSpeechSynthesizer, Keychain).
Contra: Komplett-Neuentwicklung aller Module in Swift, kein shadcn; Designvorgabe nicht umsetzbar.

### Alternative D — Merkulys .NET-Backend als Sidecar + neues Web-Frontend
Pro: ~80 % der Fachlogik sofort wiederverwendbar (inkl. 476 Tests).
Contra: zwei Laufzeiten (Rust/Node + .NET ~80 MB), Prozess-Orchestrierung, bleibt „altes Merkuly im neuen Kleid". Nur als Notausgang.

## 3. Architektur (Empfehlung A)

```
┌──────────────────────────────── Anderstand.app (Tauri 2) ────────────────────────────────┐
│  WKWebView (React/TS)                                                                    │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────────────────────────────────────┐  │
│  │ UI (shadcn)  │→ │ App-Services │→ │ core/ (TS): provider/, chat/, rag/, docs/,    │  │
│  │ Screens      │  │ (Query/Store)│  │ tools/, voice/, mail/, analytics/, prompts/   │  │
│  └─────────────┘  └──────────────┘  └───────────────┬───────────────────────────────┘  │
│                                                      │ invoke()/Channel (IPC)             │
│  ┌───────────────────────────────────────────────────▼───────────────────────────────┐  │
│  │ Rust-Commands: db (rusqlite+sqlite-vec) · keychain · fs · ocr(Vision) · capture ·  │  │
│  │ window/vibrancy · http (plugin) · updater                                           │  │
│  └─────────────────────────────────────────────────────────────────────────────────────┘  │
└──────────────┬─────────────────────────────────────────────────────┬──────────────────────┘
               │ HTTPS (eigene Keys)                                 │ Datei
   OpenAI · Azure OpenAI · Google · xAI · ElevenLabs ·        ~/Library/Application Support/
   fish.audio · Azure Speech · openregister                   Anderstand/{anderstand.db, files/, logs/}
```

Grundsätze:
- **core/ ist UI-frei und testbar** (Vitest), UI ruft nur Service-Funktionen.
- **Keys nur über Rust**: `keychain_get(provider)` liefert den Key kurzlebig an den HTTP-Aufruf; nie in DB/Dateien/Logs.
- **Streaming** über Tauri-Channels bzw. SSE-Parsing im Webview; abbrechbar (AbortController).
- **Lange Jobs** (OCR, Embeddings, PDF-Konvertierung) laufen asynchron mit Fortschritt (Toast + Jobliste), UI bleibt flüssig.
- **Dateien** (Dokumente, Bilder, Stimmen-Samples, Hintergrundmusik) liegen als Dateien unter `files/`, nur Metadaten in der DB (anders als Merkulys DB-Blob — lokal ist das Dateisystem schneller und Backups bleiben einfach).

## 4. Datenmodell (SQLite, Drizzle)

| Tabelle | Inhalt | Aus Merkuly |
|---|---|---|
| `settings` | Key/Value (Theme, Standardmodell, Retention, Sidebar-Module, Bütti-Persona) | KonfigurationsEintrag, Merkuly-Sektion |
| `providers` | Anbieter, aktiviert, Endpoint/Version (Azure), Keychain-Referenz, letzter Verbindungstest | KonfigurationService |
| `models` | Typ (text/bild/embedding), Provider, technischer Name, Anzeigename, Reihenfolge, aktiv, websuche, vision, icon, max_eingabebilder, Preise (in/out/cache/je Bild) | KiModell |
| `sessions` / `messages` | Chat-Sessions je Kanal (chat, witz, dokument, url, wissensbasis), Nachrichten mit Rolle, Inhalt (optional verschlüsselt), Modell, Tokens, Kosten, Quellen, Anhänge | ChatSession/ChatMessage |
| `attachments` | Bilder/Dokumente einer Nachricht (Dateiverweis, MIME, Größe) | Bild-Anhänge |
| `documents` / `chunks` + `vec_chunks` | Wissensbasis-Dokumente, Chunks, Embeddings (sqlite-vec) | WissensbasisDokument/-Chunk |
| `request_log` | jede KI-/Voice-/Register-Anfrage: Zeitpunkt, Feature, Provider, Modell, Tokens (input/output/cache), Preis, Dauer, Erfolg | AiRequestLog, VoiceRequestLog, OpenRegisterAbruf |
| `prompts` | Prompt-Vorlagen (Name, Text, Platzhalter, Kategorie) | PromptVorlage |
| `suggestions` | Vorschlags-Chips/Aktionen je Bereich | AdminParameter |
| `voices` / `soundtracks` | Stimmen (Provider, externe Id, System/geklont, Sample-Datei) und Hintergrundmusik (Datei, Lautstärke, Startmodus) | VoiceStimme/VoiceSoundtrack |
| `mail_messages` | importierte `.msg`/Postfach-Mails (Metadaten + Text), Markierungen, Aufgaben | MailNachricht |
| `jobs` | Hintergrund-Jobs (Typ, Status, Fortschritt, Fehler) | neu |

Performance: WAL-Modus, Indizes auf (`session_id`,`created_at`), (`feature`,`created_at`), (`model_id`),
FTS5-Volltext über Nachrichten/Dokumente für die Suche, `sqlite-vec` für k-NN über Embeddings (ausreichend bis
mehrere 100 000 Chunks). Postgres + pgvector nur als optionaler Docker-„Power-Modus" hinter demselben
Repository-Interface — nicht Teil der ersten Versionen.

## 5. Sicherheit & Datenschutz (lokal)

- API-Keys im **Keychain** (Service „Anderstand", Account = Provider). Env-Variablen nur als Dev-Fallback.
- Keine Telemetrie. Alle Daten in `~/Library/Application Support/Anderstand/`; Backup = Ordner kopieren (Backup/Restore-Knopf in „System").
- Optional: Inhalte AES-GCM-verschlüsselt (Schlüssel im Keychain) — Entscheidung README Nr. 4.
- Tauri-Härtung: CSP, Allowlist der Plugins/Commands, `plugin-http`-Scope nur auf Anbieter-Hosts.
- SSRF-Schutz der URL-Analyse aus Merkuly übernehmen (private Netze blocken).

## 6. Provider-Adapter (TypeScript)

Interface nach Merkulys `IKiProvider`: `chat()` (Streaming, Bilder, Websuche), `generateImage()`,
`editImage()`, `embed()`, `rerank()`, `price()`; dazu `VoiceProvider`: `speak()`, `clone()`, `delete()`, `test()`.
Adapter: **OpenAI** (Chat Completions/Responses + web_search, Images), **Azure OpenAI** (Deployments),
**Google Gemini** (generateContent, Image-Modelle), **xAI/Grok** (OpenAI-kompatibler Chat; Images
`/v1/images/generations` mit `aspect_ratio`/`resolution`/`quality`, Edits als JSON; Modell
`grok-imagine-image-2.0`), **ElevenLabs**, **fish.audio**, **Azure Speech** (TTS + Diktat-Token),
**openregister** (Handelsregister, optional).

## 7. Packaging, Signierung, Updates

- `cargo tauri build --bundles app,dmg` → `Anderstand.app`, `Anderstand_x.y.z_aarch64.dmg`.
- Signierung: für privaten Gebrauch ad hoc (Gatekeeper-Hinweis einmal bestätigen) oder Apple Developer ID + Notarisierung (kein Hinweis). Entscheidung beim ersten Release.
- Updates: Tauri-Updater gegen GitHub-Releases (privates Repo + Token) — optional ab Phase 7.
- Versionierung SemVer, Changelog im Repo.

## 8. Repo-Struktur (Vorschlag)

```
anderstand/
├── CLAUDE.md · README.md · package.json · pnpm-lock.yaml · vite.config.ts · tailwind.css
├── src/                      # React-App
│   ├── app/                  # Router, Layout (Shell, Sidebar, Titlebar), Provider
│   ├── screens/              # start, chat, dokument, url, bild, wissensbasis, werkzeuge, witz, mail, register, voice, auswertung, einstellungen, system
│   ├── components/ui/        # shadcn-Komponenten (generiert, angepasst)
│   ├── components/           # eigene Bausteine (MessageBubble, ModelPicker, FileDropZone, JobBadge …)
│   ├── core/                 # Fachlogik (UI-frei): provider/, chat/, rag/, docs/, tools/, voice/, mail/, analytics/, prompts/, pricing/
│   ├── db/                   # Drizzle-Schema, Migrationen, Repositories
│   └── lib/                  # Hilfsfunktionen (markdown, ipc, keychain, files)
├── src-tauri/                # Rust: main.rs, commands/ (db, keychain, ocr, capture, fs), tauri.conf.json, capabilities/
├── tests/                    # Vitest (core), E2E-Smoke
└── docs/                     # dieser Plan (aus ~/ANDERSTAND übernommen), ADRs
```
