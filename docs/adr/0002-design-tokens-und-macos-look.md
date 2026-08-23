# ADR 0002 · Design-Tokens, Schriften und macOS-Look

- **Status:** akzeptiert (Phase 0.2, 2026-08-23)
- **Kontext:** `docs/03-design-system.md` verlangt shadcn/ui („new-york", Zinc), Geist Sans/Mono lokal,
  Light/Dark mit einem Akzent (Entscheidung Nutzer: **Amber**) sowie Overlay-Titelleiste und Vibrancy-Sidebar.
  Die shadcn-CLI 4.x kennt den Stil „new-york" nicht mehr, sondern Presets; Tauri 2.11 bringt
  Fenster-Effekte (Vibrancy) direkt in der Konfiguration mit.
- **Entscheidung:**
  - **shadcn-Preset per URL** (reproduzierbar, keine Hand-Tokens):
    `shadcn init --base radix --preset "https://ui.shadcn.com/init?base=radix&style=vega&baseColor=zinc&theme=amber&iconLibrary=lucide&font=geist&rtl=false&menuAccent=subtle&menuColor=default&radius=default"`
    → `components.json` Stil `radix-vega` – der Nachfolger von „new-york" mit denselben Metriken (Button h-9 = 36 px,
    `rounded-md`, Icon-Button 36 px; Vergleich der Registry-Quellen `new-york-v4` ↔ `radix-vega`). Das kompaktere
    Preset `radix-nova` (h-8, `rounded-lg`) bleibt als Alternative; Lucide + Geist kommen aus den Preset-Parametern.
    Basis **Zinc**, Akzent **Amber** (offizielles shadcn-Theme): `--primary` Amber-700 (hell) / Amber-800 (dunkel)
    mit hellem Text für AA-Kontrast; `--sidebar-primary` Amber-600 (hell) / Amber-500 (dunkel); `--chart-1…5`
    Amber-300…800; `--ring` bleibt Zinc. Komponenten werden nur per CLI hinzugefügt (`shadcn add …` + `pnpm format`).
  - **Abhängigkeiten** (durch docs/02 §2 und docs/03 gedeckt bzw. vom Preset installiert): `tailwindcss`,
    `@tailwindcss/vite`, `shadcn` (liefert `shadcn/tailwind.css`), `lucide-react`, `radix-ui`, `class-variance-authority`,
    `clsx`, `tailwind-merge`, `tw-animate-css`, `@fontsource-variable/geist(-mono)`; zusätzlich `@types/node`
    (Dev) für den `@`-Alias in `vite.config.ts`.
  - **Schriften lokal** über `@fontsource-variable/geist` und `@fontsource-variable/geist-mono` (Variable-Fonts
    inkl. Kursiv, woff2-Subsets, von Vite gebündelt; OFL-Lizenz liegt in den Paketen – Hinweis gehört später in
    „System → Über"). Familiennamen `Geist Variable` / `Geist Mono Variable`.
  - **Maße:** Wurzelschrift bleibt 16 px, damit die rem-basierte Tailwind-Skala das 8-px-Raster und die
    Preset-Metriken liefert; Fließtext ist `text-sm` = 14 px. 13 px für dichte Tabellen (docs/03) wird als eigener
    Token eingeführt, sobald die Auswertung (7.1) kommt. Titelleistenhöhe 44 px (`h-11`), linker Einzug 88 px (`pl-22`).
  - **Dark Mode** klassenbasiert (`.dark` auf `<html>`, shadcn-Variante). Auswahl System/Hell/Dunkel in
    `src/core/theme` (UI-frei, getestet); Persistenz vorerst `localStorage` (`anderstand.theme`, getestet gegen
    Fake-Storage), ab 0.4 in der `settings`-Tabelle. Das native Fenster folgt per `getCurrentWindow().setTheme()`
    (Permission `core:window:allow-set-theme`; wirkt app-weit, `null` = System), damit Traffic-Lights und
    Vibrancy-Material passen.
  - **macOS-Look** rein per `tauri.conf.json`: `titleBarStyle: Overlay`, `hiddenTitle`, `trafficLightPosition`
    x 16 / y 24 (macOS 26 „Tahoe": 16-px-Knöpfe, Mitte ≈ 22 px – per Screenshot vermessen), `transparent: true`
    + `windowEffects.effects: ["sidebar"]`, `app.macOSPrivateApi: true` (Cargo-Feature `macos-private-api`,
    das die CLI nicht automatisch setzt) – kein eigener Rust-Code. Drag-Regionen über
    `data-tauri-drag-region="deep"` (Permission `core:window:allow-start-dragging`). `<body>` bleibt transparent;
    der Inhaltsbereich malt `bg-background`, die Seitenleiste lässt das Material durchscheinen.
- **Konsequenzen / bewusst offen:**
  - Die App ist auf macOS festgelegt (private API, Vibrancy).
  - Das Amber der Primärbuttons ist das dunklere Theme-Amber von shadcn; wer das helle `#f59e0b` (Amber-500,
    mit Amber-950-Text 6,97:1) als Button-Farbe möchte, ändert `--primary`/`--primary-foreground` sowie
    `--sidebar-primary`/`--sidebar-primary-foreground` in `:root` und `.dark` von `src/index.css`.
  - Beim Start ist das Fenster kurz nur mit Vibrancy-Material gefüllt, bis das Webview gemalt hat
    (`visible: false` + `show()` nach dem ersten Rendern ist für 0.3 vorgesehen). Ein inaktives Fenster lässt sich
    über die Drag-Region erst nach dem aktivierenden Klick ziehen (Tauri #4316; `acceptFirstMouse` bewusst nicht
    gesetzt).
