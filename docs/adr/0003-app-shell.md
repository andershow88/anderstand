# ADR 0003 · App-Shell: Start-Screen, Sidebar, Router, Palette, Menüleiste

- **Status:** akzeptiert (Phase 0.3, 2026-08-23)
- **Kontext:** `docs/03-design-system.md` §2 beschreibt den Einstieg „cleanes Fenster mit Plus → Sidebar gleitet
  ein", die ⌘K-Palette und eine native Menüleiste; `docs/02` §2 sieht TanStack Router, Zustand, cmdk und lucide vor.
- **Entscheidungen:**
  - **Modul-Register UI-frei** in `src/core/shell/module.ts` (Ids, Titel, Pfade, Phase aus docs/04, Gruppen
    Sidebar/Fuß) – Router, Sidebar und Palette leiten sich daraus ab; Typen `ModulEintrag`/`ModulPfad` liefern dem
    Router literale Pfade. Die **Ziele der Eingabekarte** (Chat, Dokument, URL, Bild, Wissensbasis, Werkzeuge,
    Witz) samt Hinweisen und die **Vorschlags-Chips** (Chat/URL/Bild) sind aus Merkulys `_AlphaStart` bzw.
    `AdminParameter` übernommen (Merkuly → Bütti); die Chips bleiben fest kodiert, bis die `suggestions`-Tabelle (1.7)
    kommt. Begrüßung nach Tageszeit wie in Merkuly (11/18 Uhr).
  - **UI-Zustand** in einem Zustand-Store (`src/app/shell-store.ts`): Sidebar sichtbar/offen, Palette, Ziel,
    Entwurf. Regel: erste Aktion blendet die Sidebar ein, ⌘N führt zum ruhigen Start zurück. Getestet.
  - **Router:** TanStack Router mit `createMemoryHistory` (Desktop-App ohne Adresszeile), Wurzel = `AppShell`,
    eine Route je Modul; Module ohne Funktion zeigen `ModulPlatzhalter` mit der Plan-Aufgabe. Navigation aus
    Menü/Store über die exportierte `router`-Instanz.
  - **Sidebar:** shadcn `sidebar` (Basis sidebar-07), `collapsible="icon"`, transparent (`--sidebar: transparent`)
    für die Vibrancy. **Einblenden** ohne Sonderlogik: `--sidebar-width`/`--sidebar-width-icon` werden am
    Provider auf `0rem` gesetzt, solange die Sidebar unsichtbar ist – die eingebauten Breiten-Transitions lassen sie
    „hereingleiten". Icon-Breite 5,5 rem, damit die Traffic-Lights frei bleiben. Mindestfenster 800 × 520, weil
    shadcn unter 768 px in den Mobil-Modus (Sheet) wechselt.
  - **⌘K-Palette:** shadcn `command` (cmdk) als Dialog; Gruppen Aktionen, Module, Verläufe (leer bis 1.1).
  - **Menüleiste** nativ über `@tauri-apps/api/menu` (Anderstand · Datei · Bearbeiten · Ansicht · Fenster · Hilfe)
    mit Accelerators ⌘, ⌘N ⌘K ⌘B; Aktionen rufen in Store/Router. Im Browser (ohne Tauri) übernimmt ein
    Keydown-Fallback (`shortcuts.ts`), in Tauri nicht – sonst Doppelauslösung.
  - **Fensterstart:** `visible: false` in der Konfiguration; `show()` + `setFocus()` direkt im ersten
    React-Effekt (Permissions `core:window:allow-show`, `allow-set-focus`) – kein Material-Blitz mehr.
    Bewusst ohne `requestAnimationFrame`: In einer unsichtbaren WKWebView feuert rAF nicht, das Fenster
    erschiene sonst nie. Zusätzlich zeigt die Rust-Seite das Fenster nach 2 s als Rückfallebene, falls das
    Webview beim Start scheitert.
- **Konsequenzen / offen:** Verläufe, Modellwahl, echte Modul-Screens folgen in Phase 1+. Die Hilfe im Menü ist
  ein deaktivierter Platzhalter bis Phase 7. Texte in der Palette/Sidebar sind Deutsch gemäß CLAUDE.md.
