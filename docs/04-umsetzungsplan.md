# 04 · Umsetzungsplan (Phasen, Aufgaben, Akzeptanzkriterien)

> Arbeitsweise: jede Phase endet mit einer **lauffähigen DMG**. Jede Aufgabe hat Akzeptanzkriterien;
> Fachlogik wird mit Vitest gegen Fakes getestet (keine echten API-Aufrufe in Tests). Nach jeder Phase:
> `pnpm test`, `pnpm lint`, `pnpm typecheck`, `cargo test`, `cargo tauri build`.
> Aufwand ist eine grobe Orientierung in gemeinsamen Arbeitssessions (Du + Claude).

## Phase 0 · Fundament (2–3 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 0.1 | Repo `anderstand` anlegen (`pnpm create tauri-app` mit React+TS), `CLAUDE.md` aus `06-claude-md-vorlage.md`, Lint/Format (ESLint, Prettier, rustfmt, clippy), Git init, erster Commit | `pnpm tauri dev` öffnet ein leeres Fenster; CI-Workflow (GitHub Actions macOS) baut |
| 0.2 | Tailwind v4 + shadcn init (new-york, Zinc), Fonts (Geist) lokal, Theme-Tokens (Light/Dark, Akzent), Titelleiste Overlay + Vibrancy-Sidebar | Theme-Umschaltung, macOS-Look sichtbar |
| 0.3 | App-Shell: Start-Screen (Eingabekarte, Plus), Sidebar-Block (einklappbar), Router, ⌘K-Palette (leer), Menüleiste, Shortcuts (⌘N, ⌘K, ⌘,) | Einstieg „cleanes Fenster → Sidebar gleitet ein" funktioniert |
| 0.4 | SQLite über Rust-Command (rusqlite, WAL) + Drizzle-Schema + Migrationen beim Start; `settings`-Repository | DB-Datei entsteht im App-Support-Ordner, Migrationen idempotent (Test) |
| 0.5 | Keychain-Commands (`keychain_set/get/delete`), Einstellungen-Screen „Anbieter & Keys" mit Verbindungstest (OpenAI zuerst) | Key wird im Schlüsselbund gespeichert, nie in DB/Logs (Test) |
| 0.6 | HTTP-Schicht (`plugin-http`, Scope auf Anbieter-Hosts), Provider-Interface + **OpenAI-Adapter** mit Streaming | `chat()` streamt Tokens in die Konsole; Fake-Provider für Tests |
| 0.7 | `request_log` + Preislogik (Tabelle aus Merkuly übernommen) | jede Anfrage erzeugt eine Log-Zeile mit Tokens/Preis |
| 0.8 | Erster DMG-Build, Ad-hoc-Signierung, Start auf deinem Mac | DMG installierbar, App startet |

## Phase 1 · Chat mit Bütti (3–4 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 1.1 | Sessions/Nachrichten (Repository, Liste in Sidebar, umbenennen/löschen, Suche FTS5) | Verläufe überleben Neustart; Suche findet Inhalte |
| 1.2 | Chat-Screen: Bubbles, Markdown (react-markdown + shiki), Streaming-Cursor, Abbrechen, Kopieren, Kosten-Pille | Antworten streamen, Code ist kopierbar |
| 1.3 | Modelle-Verwaltung (Einstellungen → Modelle; Typ/Provider/Name/Reihenfolge/aktiv/Websuche/Vision/Icon), Modell-Picker | Modelle pflegbar; Picker zeigt Provider-Badges |
| 1.4 | Adapter **Azure OpenAI**, **Google Gemini**, **xAI/Grok** (Chat) + Verbindungstests | alle vier Anbieter streamen; Fakes getestet |
| 1.5 | Bild-Anhänge (Vision): Datei/Drop/Clipboard, Screenshot-Werkzeug (Capture-Permission, Bereich wählen, Verkleinern) | Screenshot landet als Anhang im Chat |
| 1.6 | Websuche-Modus (OpenAI Responses + web_search, Quellen-Karten) | Quellen erscheinen unter der Antwort |
| 1.7 | Bütti-Persona (Systemprompt, Name, Begrüßung, Avatar-Platzhalter), Vorschlags-Chips aus `suggestions` | Start-Screen spricht als Bütti |
| 1.8 | Prompt-Vorlagen (Verwaltung + `/`-Schnellzugriff im Composer) | Vorlage füllt Eingabe mit Platzhaltern |
| 1.9 | Datenschutz-Prüfer (Hinweis vor dem Senden, abschaltbar) | Warnung bei IBAN/E-Mail/… |
| 1.10 | Session-Export JSON/CSV (Design aus Merkuly-Spike) | Export-Datei korrekt, Test |

## Phase 2 · Dokumente & URL (2 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 2.1 | Textextraktion: PDF (pdfjs), DOCX (mammoth), TXT/MD; Limits + Kürzung wie Merkuly | Texte der Testdateien korrekt (Test) |
| 2.2 | Dokumenten-Screen mit Aktionen + Folgefragen-Chat, Anhänge, langes Timeout | Analyse-Flow komplett |
| 2.3 | URL-Analyse mit SSRF-Schutz (private Netze, Redirect-Limit), Aktionen, Titel/Host-Karte | Blockliste getestet |

## Phase 3 · Bildstudio & Witz (2 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 3.1 | Bildgenerierung: OpenAI gpt-image, Gemini-Image, **Grok** (`grok-imagine-image-2.0`, aspect_ratio/resolution/quality, b64) | je Provider ein Bild erzeugbar; Preise im Log |
| 3.2 | Bildbearbeitung (Mehrfach-Upload, Maske wo unterstützt, Presets), Galerie, Speichern | Edit-Flow je Provider (Grok ohne Maske) |
| 3.3 | Witz des Tages (eigener Kanal, Streaming) | Kanal funktioniert |

## Phase 4 · Wissensbasis / RAG (2–3 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 4.1 | Dokumentverwaltung (Upload, Status, Reindex, Toggle, Löschen) + Job-System mit Fortschritt | Jobs sichtbar, abbrechbar |
| 4.2 | Chunking + Embeddings (OpenAI/Azure/Gemini) + `sqlite-vec` k-NN + optional Rerank | Suche liefert relevante Chunks (Test mit Fake-Embeddings) |
| 4.3 | Wissensbasis-Dialog mit Quellen, Folgefrage-Boost (letzte Dok-Ids) | Quellen korrekt verlinkt |

## Phase 5 · Werkzeuge (3 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 5.1 | PDF-Basis (pdf-lib/pdfjs): zusammenführen, splitten, Text, Info, Seiten reorganisieren, Metadaten entfernen, Bilder→PDF, PDF→Bilder (ZIP), Wasserzeichen | je Werkzeug Test mit Beispiel-PDF |
| 5.2 | OCR nativ (macOS Vision über Rust/Swift-Helfer), „durchsuchbares PDF" (Textlayer), Fallback tesseract.js | OCR-Qualität auf Testscans ok |
| 5.3 | Verschlüsseln/Entschlüsseln/Komprimieren (Rust-Bibliothek oder qpdf/Ghostscript, falls installiert — sauberer Hinweis, wenn nicht) | klare Fehlermeldung ohne Abhängigkeit |
| 5.4 | PDF→Office / PDF/A über installiertes LibreOffice (optional, Erkennung wie Merkuly) | funktioniert, wenn `soffice` vorhanden |
| 5.5 | Text + KI-Stichpunkte, QR-Code, Datei-Hash, Passwort-Generator | Tests |

## Phase 6 · Voice, Mail, Handelsregister (3 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 6.1 | Vorlesen (Azure Speech, ElevenLabs, fish.audio), Markdown→Klartext, Stopp, Standardstimme | Vorlesen in Chat/Witz |
| 6.2 | Diktat (Azure Speech SDK oder nativ macOS Speech) in allen Eingaben | Live-Transkript |
| 6.3 | Voicestudio: Stimmen klonen, kopieren, löschen, Text vertonen/Download | wie Merkuly |
| 6.4 | **Hintergrundmusik** je Stimme (Datei, Lautstärke, Startmodus „mit Stimme"/„beim Klick", Vorhören) — Logik aus `voice.js` portieren | Verhalten identisch zu Merkuly v7.12 |
| 6.5 | Mailassistent: `.msg`-Import (msgreader), Liste/Detail, Zusammenfassung, Aufgaben, Antwortentwurf; Postfach-Anbindung je Entscheidung | Import + Analyse laufen |
| 6.6 | Handelsregister (openregister) — optional | Suche + Dashboard + Credits |

## Phase 7 · Auswertung, Politur, Release (2 Sessions)

| Nr | Aufgabe | Akzeptanz |
|---|---|---|
| 7.1 | Auswertung (KPIs, Zeitreihen, ccusage-Tabellen mit Drill-down, Verteilungen, Budget, Export) | alle Kennzahlen stimmen mit `request_log` überein (Test) |
| 7.2 | System-Screen: Backup/Restore, Logs, Retention-Cleanup, Update-Prüfung | Backup-Datei wiederherstellbar |
| 7.3 | Politur: Leer-/Ladezustände, Shortcuts, Kontextmenüs, Benachrichtigungen, Barrierefreiheit | Checkliste 03 §6 erfüllt |
| 7.4 | Release: Versionierung, Changelog, Signierung (ad hoc oder Developer-ID + Notarisierung), DMG, optional Updater | `Anderstand_1.0.0.dmg` |

## Teststrategie

- **Vitest**: core/ (Provider gegen Fake-HTTP, Markdown→Klartext, Chunking, Preise, Export, SSRF-Regeln, Soundtrack-Zustandsautomat).
- **Rust**: DB-Migrationen idempotent, Keychain-Roundtrip (lokal), OCR-Smoke.
- **E2E-Smoke** (optional): App startet, Start → Chat → Einstellungen.
- **Manuell je Phase**: DMG installieren, 10-Minuten-Durchlauf nach Checkliste.

## Risiken & Gegenmaßnahmen

| Risiko | Maßnahme |
|---|---|
| Rust-Einstieg bremst | Rust bleibt dünn (Commands); bei Bedarf Alternative B (Electron) mit demselben Frontend |
| PDF-Sonderfunktionen (Verschlüsseln, Komprimieren, Office, PDF/A) ohne native Tools | Stufenmodell: reines JS → Rust-Crate → optionale CLI (qpdf/Ghostscript/LibreOffice) mit klarer Meldung |
| CORS/Proxy bei Anbietern | alle Aufrufe über `plugin-http` (kein Browser-CORS), System-Proxy automatisch |
| Kosten laufen davon | `request_log` ab Phase 0, Budget-Warnung in Phase 7, Kosten-Pille je Antwort |
| Gatekeeper/Notarisierung | erst ad hoc; Developer-ID nur, wenn nötig |
| Große Dateien/Jobs blockieren UI | Job-System mit Fortschritt, Web Worker/Rust für CPU-lastiges |

## Kickoff-Checkliste (erste Session im neuen Terminal)

1. Entscheidungen aus README bestätigen (Stack A, SQLite, Keychain, offene Fragen 1–6).
2. Toolchain prüfen (`05-einrichtung-und-apikeys.md`).
3. Phase 0.1–0.3 umsetzen, dann erste DMG (0.8) vorziehen, damit der Build-Weg früh steht.
