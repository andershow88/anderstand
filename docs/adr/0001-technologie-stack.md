# ADR 0001 · Technologie-Stack

- **Status:** akzeptiert (Kickoff, 2026-08-23)
- **Kontext:** Anderstand ist eine private, lokale macOS-App (DMG) mit eigenen API-Keys. Die Alternativen
  (Electron, native SwiftUI, .NET-Sidecar) sind in `../02-architektur-und-stack.md` §2 bewertet.
- **Entscheidung:** Empfehlung A aus dem Plan gilt:
  - App-Hülle **Tauri 2** (Rust, native WKWebView), Rust bewusst dünn (DB, Keychain, Dateien, OCR, Fenster).
  - UI **React 19 + TypeScript**, Vite, **Tailwind v4 + shadcn/ui** (new-york, Zinc), Fachlogik als
    UI-freie TypeScript-Module unter `src/core/`.
  - Datenbank **SQLite** (rusqlite, WAL) + `sqlite-vec`, Schema/Migrationen mit Drizzle.
  - API-Keys ausschließlich im **macOS-Schlüsselbund**.
  - Single-User, keine Anmeldung/Rollen.
- **Beim Kickoff zusätzlich festgelegt (nicht aus dem Plan):** Bundle-Identifier `de.anderstand.desktop`
  (ohne `.app`-Suffix – Tauri warnt sonst wegen Kollision mit der Bundle-Endung), Paketmanager pnpm,
  Node ≥ 24 (aktuelle LTS), Rust stable.
- **Konsequenzen:** Eine Logiksprache (TypeScript) für UI und Fachlogik; Merkulys C#-Services dienen als
  Vorlage für die Portierung. Das React-Frontend bliebe bei einem Wechsel auf Electron (Alternative B) 1:1 nutzbar.
