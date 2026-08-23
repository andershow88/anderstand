# Anderstand

Private macOS-App mit dem KI-Assistenten **Bütti** — der lokale Nachfolger von Merkuly.
Läuft komplett auf dem eigenen Mac, nutzt eigene API-Keys (OpenAI, Azure OpenAI, Google Gemini,
xAI/Grok, ElevenLabs, fish.audio, Azure Speech, openregister) und spricht direkt mit den Anbietern.

## Stack

Tauri 2 (Rust, WKWebView) · React 19 + TypeScript · Vite · Tailwind v4 + shadcn/ui · SQLite (rusqlite + sqlite-vec) ·
API-Keys im macOS-Schlüsselbund. Details: [`docs/02-architektur-und-stack.md`](docs/02-architektur-und-stack.md).

## Voraussetzungen

- macOS (Apple Silicon), Xcode Command Line Tools (`xcode-select --install`)
- Rust stable (`rustup`), Node.js ≥ 24, pnpm (siehe [`docs/05-einrichtung-und-apikeys.md`](docs/05-einrichtung-und-apikeys.md))

## Entwicklung

```bash
pnpm install          # Abhängigkeiten
pnpm tauri dev        # App im Entwicklungsmodus (Vite + Rust)
pnpm check            # alle Qualitäts-Gates: typecheck, lint, format, test, rustfmt, clippy, cargo test
pnpm tauri build --bundles app,dmg   # Anderstand.app + DMG (src-tauri/target/release/bundle/)
```

## Plan

Der verbindliche Umsetzungsplan liegt in [`docs/04-umsetzungsplan.md`](docs/04-umsetzungsplan.md);
die Übersicht aller Planungsdokumente in [`docs/README.md`](docs/README.md).
Arbeitsregeln für gemeinsame Sessions mit Claude: [`CLAUDE.md`](CLAUDE.md).
