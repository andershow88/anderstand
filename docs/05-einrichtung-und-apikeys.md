# 05 · Einrichtung, Toolchain & API-Keys

## 1. Entwicklungsumgebung (einmalig)

| Werkzeug | Zweck | Installation |
|---|---|---|
| Xcode Command Line Tools | Compiler, Codesign | `xcode-select --install` |
| Rust (stable) | Tauri-Kern | `curl https://sh.rustup.rs -sSf \| sh` → `rustup default stable` |
| Node.js (aktuelle LTS) + pnpm | Frontend | `brew install node pnpm` (oder fnm/volta) |
| Tauri CLI | Dev/Build | kommt per `pnpm add -D @tauri-apps/cli` ins Projekt |
| Git + GitHub CLI | Repo, Releases | `brew install gh` → `gh auth login` (für spätere Pushes/Updates) |
| optional: LibreOffice | PDF→Office, PDF/A (Werkzeuge 5.4) | `brew install --cask libreoffice` |
| optional: qpdf, Ghostscript | PDF verschlüsseln/komprimieren (Werkzeuge 5.3) | `brew install qpdf ghostscript` |
| optional: Docker Desktop | nur „Power-Modus" Postgres+pgvector (nicht für den Start) | — |

Prüfung: `rustc --version`, `node --version`, `pnpm --version`, `cargo tauri --version` (nach 0.1).

## 2. API-Keys — welche, wofür, woher

| Anbieter | Wofür in Anderstand | Key / Einstellungen | Woher |
|---|---|---|---|
| **OpenAI** | Chat (GPT), Websuche (Responses), Bilder (gpt-image), Embeddings | `OPENAI_API_KEY` | platform.openai.com → API keys |
| **Azure OpenAI** | Chat/Bilder/Embeddings über eigene Ressource | Key + Endpoint + API-Version + Deployment-Namen | Azure-Portal → Ressource → Keys & Endpoint |
| **Google Gemini** | Chat, Bild-Modelle (Gemini Image), Embeddings | `GOOGLE_API_KEY` | aistudio.google.com |
| **xAI / Grok** | Chat (Grok), Bilder (`grok-imagine-image-2.0`), Bildbearbeitung | `XAI_API_KEY` | console.x.ai |
| **Azure Speech** | Vorlesen (Standardstimmen), Diktat | Key + Region | Azure-Portal → Speech-Ressource |
| **ElevenLabs** | Stimmen klonen, Vorlesen mit Klonstimme | `ELEVENLABS_API_KEY` | elevenlabs.io |
| **fish.audio** | Stimmen klonen, Vorlesen | `FISHAUDIO_API_KEY` | fish.audio |
| **openregister** (optional) | Handelsregister | `OPENREGISTER_API_KEY` | openregister.de |
| optional Rerank-Dienst | Wissensbasis-Reranking | Endpoint + Key | je nach Anbieter |

Ablage: **ausschließlich im macOS-Schlüsselbund** (über den Einstellungen-Screen der App). Für die Entwicklung
akzeptiert die App dieselben Namen als Umgebungsvariablen (`.env.local`, nicht versioniert) — Vorrang hat der Schlüsselbund.

## 3. Erststart-Assistent (in der App, Phase 0.5/1.3)

1. Begrüßung durch Bütti, Theme wählen.
2. Anbieter aktivieren und Keys eintragen → Verbindungstest pro Anbieter (grüner Haken).
3. Modelle übernehmen: Vorschlagsliste je Anbieter (aktuelle Chat-, Bild-, Embedding-Modelle) per Klick anlegen; Standardmodell wählen.
4. Optional: Voice einrichten (Azure Speech/ElevenLabs), Standardstimme, Hintergrundmusik.
5. Fertig → Start-Screen. Alles später unter Einstellungen änderbar.

## 4. Daten & Backup

- Datenordner: `~/Library/Application Support/Anderstand/` (`anderstand.db`, `files/`, `logs/`). Entwicklungs-Builds nutzen `anderstand-dev.db` (ADR 0004).
- Backup: „System → Backup erstellen" (ZIP des Ordners) / „Wiederherstellen". Keys sind nicht im Backup (Schlüsselbund).
- Deinstallation: App löschen + Datenordner löschen + Keychain-Einträge „Anderstand" entfernen.

## 5. Merkuly-Referenz beim Bauen

- Quellcode: `/Users/andersonbuettenbender/merkuly-main` (nur lesen). Besonders nützlich:
  `Services/Providers/*` (Request-/Response-Formate, Preise), `Services/Voice/*`, `Services/WissensbasisService.cs`,
  `Services/MerkurTools/*`, `Services/MailAssistent/MsgLeser.cs`, `wwwroot/js/voice.js`, `wwwroot/js/bildschirmfoto.js`,
  `Views/Shared/_AlphaStart.cshtml` (Startbildschirm), `docs/session-export-design.md`.
- Testdaten: `tests/Merkuly.Tests/TestDaten/` (Beispieldateien für Werkzeuge/Mail).
- Die Merkuly-Tests beschreiben das erwartete Verhalten (z. B. Markdown→Klartext, SSRF, Upload-Limits) und können
  als Vitest-Fälle nachgebaut werden.
