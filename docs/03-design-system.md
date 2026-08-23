# 03 · Design-System & Screens

## 1. Designrichtung

- **Referenzen:** shadcn/ui (Stil „new-york": ruhige Flächen, feine 1-px-Ränder, 6–10 px Radien, klare
  Typografie, zurückhaltende Schatten) und ccusage (Auswertung: dichte, farbcodierte Tabellen mit Summen,
  kompakter Modus, Drill-down von Monat → Tag → Session).
- **Haltung:** „cleaner Werkzeugkasten" — viel Weißraum auf dem Startbildschirm, dichte Information dort, wo
  gearbeitet wird (Chat, Tabellen). Keine Bank-Anmutung, keine Mascot-Flächen (Platzhalter für später).
- **Theme:** Light + Dark (Systemfolge, umschaltbar). Basis **Zinc/Graphit**; **ein** Akzent für Primäraktionen
  und Bütti-Elemente (Vorschlag: warmes Amber `#f59e0b`-Familie oder ein kühles Indigo — README Nr. 1).
  Semantische Farben: Erfolg/Warnung/Fehler/Info wie shadcn.
- **Schrift:** Geist Sans (UI) + Geist Mono (Code/Tokens/Tabellen) — lokal gebündelt, keine externen Fonts.
  Größen 13/14 px Fließtext (macOS-typisch), 8-px-Raster.
- **Bewegung:** nur Mikro-Interaktionen (Hover, Erscheinen der Sidebar, Streaming-Cursor); `prefers-reduced-motion` respektieren.
- **Nativ fühlen:** Titelleiste mit eingerückten Traffic-Lights (Overlay-Titlebar), Sidebar mit macOS-Vibrancy,
  native Menüleiste (Datei/Bearbeiten/Ansicht/Fenster/Hilfe), ⌘-Shortcuts, Drag-&-Drop von Dateien in jedes Fenster,
  Kontextmenüs, System-Benachrichtigungen bei fertigen Jobs.

## 2. App-Shell: „cleanes Fenster mit Plus → Sidebar"

1. **Start** (nach dem Öffnen oder ⌘N): ein ruhiges Fenster ohne Sidebar. Mittig eine **Eingabekarte**
   („Womit kann Bütti helfen?") mit Modellwahl, Ziel-Auswahl (Chat · Dokument · URL · Bild · Wissensbasis · Werkzeuge …)
   und 4–6 Vorschlags-Chips; darunter ein großer **Plus-Button** („Neu …") als Sekundäreinstieg.
   Entspricht Merkulys `_AlphaStart` (Eingabekarte, Ziel-Menü, Modell-Picker, Chips).
2. Mit der ersten Aktion **gleitet die Sidebar ein** (shadcn Sidebar-Block, einklappbar auf Icon-Breite):
   oben Bütti-Kopf + Suche (⌘K), dann **Verläufe** (gruppiert nach Heute/Gestern/7 Tage, umbenennen/löschen/exportieren),
   darunter **Module** (Chat, Dokumente, URL, Bildstudio, Wissensbasis, Werkzeuge, Witz des Tages, Mail, Handelsregister, Voice),
   unten **Auswertung**, **Einstellungen**, Theme.
3. **⌘K Command-Palette:** Module, Verläufe, Aktionen („Neuer Chat mit GPT-5", „Screenshot an Bütti"), Prompt-Vorlagen.
4. **Rechte Leiste (optional, einklappbar)** im Chat: Modell/Parameter, angehängte Dateien, Quellen (RAG), Kosten der Session.

## 3. Screens (Mapping zu Merkuly)

| Screen | Kern-UI | Besonderheiten |
|---|---|---|
| **Chat** | Nachrichtenliste (Bubbles, Markdown, Code mit Kopieren, Streaming-Cursor), Eingabe mit Anhängen (Datei/Bild/Screenshot), Modell-Picker, Websuche-Schalter, Vorlesen/Stopp, Prompt-Vorlagen (`/`) | Bütti-Avatar-Platzhalter; Quellen-Karten bei Websuche/RAG; Kosten-Pille je Antwort |
| **Dokumente** | Drop-Zone, Aktionen (Zusammenfassen, Kernaussagen, Erklären, Übersetzen, Vertragsprüfung, Frage), Ergebnis + Folgefragen als Chat | Fortschritt für Extraktion/Analyse |
| **URL** | URL-Feld, Aktionen, Vorschau-Karte (Titel/Host), Ergebnis-Chat | SSRF-Hinweise verständlich |
| **Bildstudio** | Prompt, Modell (gpt-image/Gemini/Grok), Größe/Seitenverhältnis/Qualität je Provider, Galerie, Bearbeiten (Mehrfach-Upload, Maske), Presets | Verlauf als Kacheln, Download/Kopieren |
| **Wissensbasis** | Dokumentliste (Status, Chunks, Reindex), Upload, Frage-Chat mit Quellen | Index-Jobs mit Fortschritt |
| **Werkzeuge** | Kachel-Raster der 14 Werkzeuge, je Werkzeug ein Panel mit Drop-Zone und Optionen | Ergebnis als Datei speichern/teilen; OCR nativ |
| **Witz des Tages** | eigener kleiner Chat | Vorlesen + Hintergrundmusik |
| **Mail** | Liste/Detail/Aktionen (Zusammenfassung, Aufgaben, Antwortentwurf), `.msg`-Import per Drop | Postfach-Anbindung je Entscheidung |
| **Handelsregister** | Suche, Firmen-Dashboard, Credit-Anzeige | optional |
| **Voice / Voicestudio** | Stimmen (Karten), Klonen, Standardstimme, Text vertonen, Hintergrundmusik (Datei, Lautstärke, Startmodus) | Diktat-Button in allen Eingaben |
| **Auswertung** | siehe Abschnitt 4 | |
| **Einstellungen** | Tabs: Anbieter & Keys · Modelle · Prompts · Vorschläge · Voice · Module/Sidebar · Darstellung · Daten (Retention, Backup) | Verbindungstest je Anbieter |
| **System** | Version, DB-Pfad/-Größe, Logs, Backup/Restore, Updates | ersetzt Diagnose |

## 4. Auswertung (ccusage-inspiriert)

- **KPI-Zeile:** Kosten heute / 7 Tage / Monat, Anfragen, Tokens (Input/Output/Cache), Bilder, Voice-Zeichen — mit Sparklines.
- **Zeitreihen:** gestapelte Balken pro Tag (Kosten nach Provider oder Modell), umschaltbar Tag/Woche/Monat.
- **Tabellen (ccusage-Stil):** Tag · Modelle (Aufzählung) · Input · Output · Cache · Kosten · Anfragen, mit Summenzeile,
  kompakter Modus, Sortierung, Export JSON/CSV. Drill-down: Monat → Tag → Sessions.
- **Verteilungen:** Donut nach Provider, Balken nach Feature (Chat, Dokument, URL, Bild, RAG, Voice, Register).
- **Sessions:** teuerste/längste Sessions, Modellwechsel, durchschnittliche Antwortzeit.
- **Voice/Register:** Zeichen je Anbieter, Klon-Vorgänge, openregister-Credits.
- **Budget (neu):** Monatsbudget in €/USD mit Fortschrittsbalken und Warnung.
- Technik: shadcn Charts (Recharts), TanStack Table, Zahlenformat de-DE, Zeitzone lokal.

## 5. Komponenten-Bausteine (eigene, auf shadcn aufsetzend)

`AppShell`, `TitleBar`, `Sidebar` (Block sidebar-07 als Basis), `CommandPalette`, `StartCard`, `ModelPicker`
(Provider-Badges wie Merkuly: OpenAI/Gemini/Azure/Grok), `MessageList`/`MessageBubble` (Markdown, Code, Quellen, Kosten),
`Composer` (Anhänge, Screenshot, Diktat, Prompt-Vorlagen), `FileDropZone`, `JobBadge`/`JobList`, `CostPill`,
`ProviderCard` (Key-Status, Test), `VoiceCard`, `SoundtrackForm`, `StatTile`, `UsageTable`, `DataTable`.

## 6. Barrierefreiheit & Qualität

Tastaturbedienung durchgängig (Radix-Primitives), sichtbare Fokusringe, Kontrast AA, `aria-live` für Streaming/Jobs,
Texte Deutsch mit klaren Fehlermeldungen (Muster Merkuly), Leerzustände mit Handlungsaufforderung, Ladezustände (Skeletons).
