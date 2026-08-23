# 01 · Analyse Merkuly → Anderstand: Funktionsinventar

> Quelle: `/Users/andersonbuettenbender/merkuly-main` (ASP.NET Core MVC, .NET 10, EF Core, SQLite/Postgres;
> ~26 000 Zeilen C#, 65 Razor-Views mit ~35 000 Zeilen, ~15 000 Zeilen JS/CSS, 476 Tests).
> Jede Zeile nennt die Quelldateien, damit die Portierung Modul für Modul am Original entlang läuft.

Legende: **MIT** = übernehmen · **ANPASSEN** = übernehmen, aber umbauen · **WEG** = nicht übernehmen

## A. Kernfunktionen (Nutzer-sichtbar)

| # | Funktion (Merkuly) | Entscheidung | Anderstand | Quellen in Merkuly |
|---|---|---|---|---|
| 1 | **Startbildschirm** — cleanes Fenster, Eingabekarte mit Modellwahl, Ziel-Auswahl (Chat/Dokument/URL/…), Vorschlags-Chips, Plus-Einstieg; Sidebar erscheint danach | MIT | Gleicher Einstieg, modern umgesetzt (siehe 03) | `Views/Shared/_AlphaStart.cshtml`, `HomeController.cs` |
| 2 | **Chat** — Sessions, Verlauf (verschlüsselt), Streaming (SSE), Markdown, Modelle je Provider, Modell-Wechsel, Bild-Anhänge (Vision), Screenshot-Aufnahme, Websuche-Modus (OpenAI Responses + web_search), Kopieren/Feedback, Vorlesen | MIT | Identisch, plus Bütti-Persona; Provider um xAI/Grok ergänzen | `Controllers/KiController.cs`, `SessionController.cs`, `Services/MerkulyAiService.cs`, `Services/Streaming/SseWriter.cs`, `Services/Providers/*`, `wwwroot/js/bildschirmfoto.js`, `Views/Ki/Chat.cshtml` |
| 3 | **URL-Analyse** — Webseite laden, SSRF-Schutz, Analyse-Aktionen, Bild-Titel | MIT | Identisch | `Controllers/UrlController.cs`, `Views/Url/Index.cshtml` |
| 4 | **Dokumenten-Analyse** — PDF/DOCX/TXT, Aktionen (zusammenfassen, Kernaussagen, erklären, übersetzen, Vertragsprüfung, Frage), Folgefragen, Anhänge, langes Timeout | MIT | Identisch | `Controllers/DokumentController.cs`, `Services/Dokument/TextExtractor.cs`, `Views/Dokument/Index.cshtml` |
| 5 | **Bildstudio** — Bildgenerierung + Bildbearbeitung (Image-to-Image, Mehrfach-Upload, Maske), Presets | MIT | Identisch; Modelle: gpt-image, Gemini-Image, **grok-imagine-image** (neuer xAI-Adapter) | `Controllers/BildController.cs`, `Services/BildAnhaenge.cs`, Presets-Seed in `Data/DbInitializer.cs` |
| 6 | **Wissensbasis (RAG)** — Dokumente hochladen, Chunking, Embeddings, Vektorsuche, optionales Rerank, Dialog mit Quellen, Verwaltung (Upload/Reindex/Toggle/Löschen) | MIT | Identisch; Vektorsuche lokal in SQLite (`sqlite-vec`) | `Controllers/WissensbasisController.cs`, `WissensbasisDocsController.cs`, `Services/WissensbasisService.cs`, `WissensbasisDialogService.cs`, `EmbeddingService.cs`, `RerankService.cs`, `Models/Wissensbasis.cs` |
| 7 | **Werkzeuge („Merkur-Tools")** — 14 Werkzeuge: PDF zusammenführen, splitten, Text, Info, verschlüsseln/entschlüsseln, komprimieren, Seiten reorganisieren, Metadaten entfernen, Bilder→PDF, PDF→Bilder, PDF/A, PDF→Office, durchsuchbares PDF (OCR), Wasserzeichen, Text+KI-Stichpunkte, QR-Code, Datei-Hash, Passwort-Generator | ANPASSEN | Übernehmen als „Werkzeuge"; OCR nativ über macOS Vision; Office/PDF-A-Konvertierung optional über installiertes LibreOffice (wie Merkuly) | `Controllers/MerkurToolsController.cs`, `Services/MerkurTools/*`, `Views/MerkurTools/Index.cshtml` |
| 8 | **Witz des Tages** — eigener Chat-Kanal mit Streaming, Vorlesen | MIT | Identisch (Spaßmodul) | `Controllers/WitzController.cs`, `Views/Witz/Index.cshtml` |
| 9 | **Mailassistent** — Mail-Arbeitsplatz: Liste, Detail, Zusammenfassung, „meine Aufgaben", freie Analyse, Antwortentwurf, Weiterleiten, `.msg`-Import; in Merkuly nur Demo-Quelle | ANPASSEN | `.msg`-Import + Analyse übernehmen; echte Postfach-Anbindung = offene Frage (README Nr. 2) | `Controllers/MailAssistentController.cs`, `Services/MailAssistent/*` (`MsgLeser.cs`, `IMailQuelle.cs`), `Models/MailAssistent/MailNachricht.cs` |
| 10 | **Handelsregister** — Firmensuche und Dashboard über openregister.de (Credits) | ANPASSEN | Optionales Modul (README Nr. 3) | `Controllers/HandelsregisterController.cs`, `Services/OpenRegister/*`, `Models/OpenRegister/*` |
| 11 | **Voice** — Vorlesen (Azure Speech, ElevenLabs, fish.audio), Diktat (Azure Speech SDK), **Voicestudio** (Stimmen klonen, Standardstimme, Text vertonen, **Hintergrundmusik je Stimme mit Lautstärke + Startmodus**) | MIT | Identisch; Diktat alternativ nativ (macOS Speech) | `Controllers/VoiceController.cs`, `VoiceStudioController.cs`, `Services/Voice/*`, `wwwroot/js/voice.js`, `Views/VoiceStudio/Index.cshtml` |
| 12 | **Session-Export** (JSON/CSV) — in Merkuly nur als Design-Spike | MIT | Von Anfang an einbauen (einfach, wertvoll) | `docs/session-export-design.md` |

## B. Verwaltung & Auswertung

| # | Funktion | Entscheidung | Anderstand | Quellen |
|---|---|---|---|---|
| 13 | **API-Keys** (OpenAI, Google, Azure OpenAI inkl. Endpoint/Version, Embedding, Rerank, Azure Speech, ElevenLabs, fish.audio, openregister), verschlüsselt in DB, Env-Fallback, Verbindungstest | ANPASSEN | Keys im **macOS-Schlüsselbund**, Einstellungen-Screen mit Verbindungstest; **+ xAI/Grok** | `Services/KonfigurationService.cs`, `EinstellungenController.cs` (ApiKeySpeichern, Verbindungstest), `Views/Einstellungen/Index.cshtml` |
| 14 | **KI-Modelle** pflegen (Typ Text/Bild/Embedding, Provider, technischer Name, Anzeigename, Reihenfolge, aktiv, Websuche, Vision, Icon, MaxEingabeBilder), Dubletten-Regel | MIT | Identisch + Provider xAI; Vorschlagsliste aktueller Modelle je Provider | `Models/KiModell.cs`, `EinstellungenController.cs` (Anlegen/Bearbeiten), Tests `KiModellDublettenTests.cs` |
| 15 | **KI-Standards / Prompt-Vorlagen** (PromptGlossar) | MIT | „Prompts" — Vorlagen mit Platzhaltern, Schnellzugriff im Chat | `Models/PromptVorlage.cs`, `Services/PromptVorlage*Service.cs`, `Views/Einstellungen/PromptGlossar.cshtml` |
| 16 | **Parameter** (UI-Vorgaben: Vorschlags-Chips, Dropdown-Aktionen, Hilfetexte, Sprachen) | ANPASSEN | Vereinfacht als editierbare Vorschläge/Aktionen in den Einstellungen | `Models/AdminParameter.cs`, `Services/Parameter*Service.cs`, `Views/Einstellungen/Parameter.cshtml` |
| 17 | **Auswertung** — Anfragen pro Nutzer/Modell/Tag, Kosten (USD), Voice-Nutzung je Anbieter, Online-Anzeige | ANPASSEN | **Herzstück neu**: ccusage-inspiriertes Dashboard (siehe 03), ohne Nutzer-Dimension | `Views/Einstellungen/Auswertung.cshtml`, `Models/AiRequestLog.cs`, `VoiceRequestLog.cs`, `OpenRegisterAbruf.cs` |
| 18 | **Diagnose** (DataProtection, Keys-Status, Version) | ANPASSEN | „System"-Seite: Version, DB-Pfad/-Größe, Keychain-Status, Logs, Backup/Restore | `Views/Einstellungen/Diagnose.cshtml`, `Services/DataProtectionStatus.cs` |
| 19 | **Menü-Sichtbarkeit** pro Eintrag (Admin) | ANPASSEN | Persönliches Ein-/Ausblenden von Modulen in der Sidebar (ohne Rollen) | `Models/MenuSichtbarkeit.cs`, `Services/MenuVisibility.cs` |
| 20 | **Chat-Retention/Cleanup** (ChatRetentionDays, CleanupIntervalMinutes) | MIT | Einstellbar, Standard „nie löschen" (privat) | `Services/SessionCleanupService.cs` |
| 21 | **Datenschutz-Prüfer** (SensibleDatenPruefer) | MIT | Optionaler Hinweis vor dem Senden | `Services/SensibleDatenPruefer.cs` |
| 22 | **Verschlüsselung** (AES-256-GCM Chat-Inhalte) | ANPASSEN | Optional (README Nr. 4); Schlüssel im Keychain | `Services/EncryptionService.cs`, `docs/runbooks/content-key-rotation.md` |

## C. Fällt weg

| Funktion | Grund | Quellen (zur Kenntnis, nicht portieren) |
|---|---|---|
| Login (AD/LDAP, DevBypass, Demo-User), Cookie-Refresh, BIS-Rechte, Policies, Mock-Testmodus, Login-Events, Online-Anzeige | Single-User, keine Berechtigungsstruktur | `AccountController.cs`, `Services/Bis/*`, `Services/Mock/*`, `Middleware/NutzerAktivitaetMiddleware.cs`, `Models/LoginEvent.cs` |
| Eigenanwendungen / DB-Frage (NL2SQL über BauPro, BauProWeb, Archiv, LeasiNet, Datenpool), SQL-Validator, Jasper-Harvester, DB-Fehler-Log | Bankspezifisch | `DbFrageController.cs`, `Services/BauPro/*`, `Models/DbFrageFehler.cs`, `*.sql`, `Reports/` |
| Plattform & Vision / KI-Strategie (Enterprise) | Bankspezifisch | `EnterpriseController.cs`, `Views/Enterprise/*`, `Views/Hilfe/Interaktiv/_Strategie.cshtml` |
| Eigensupport/Hilfe, interaktive Hilfe, Einführung (Onboarding), Pflicht-Checkliste, KI-Schulung + Zertifikat | Deine Vorgabe | `HilfeController.cs`, `OnboardingController.cs`, `SchulungController.cs`, `Services/Schulung/*`, `Filters/OnboardingRequiredFilter.cs` |
| Domain-Glossar | Deine Vorgabe | `Models/DomainGlossarEintrag.cs`, `Services/DomainGlossarService.cs`, `Views/Einstellungen/Glossar.cshtml` |
| ALPHA/BETA-Modus, MerkurHub-SSO, IIS/web.config, publish.sh/ps1, Deploy-Doku | Betriebsmodell Bank | `Services/ApplicationModeService.cs`, `web.config`, `DEPLOY-IIS.md` |
| Maskottchen, Merkur-Farben (Petrol/Gold), Logos, Persona-Text „interner KI-Assistent" | Neu: Anderstand/Bütti | `wwwroot/images/*`, `wwwroot/css/merkuly.css` (Design-Tokens), `appsettings.json:Merkuly:Persona` |

## D. Was sich aus der Architektur von Merkuly lohnt zu übernehmen (als Muster)

- **Provider-Abstraktion** `IKiProvider` (Chat, Bild erzeugen, Bild bearbeiten, Preisberechnung) → in TypeScript als `Provider`-Interface mit Adaptern OpenAI / Azure / Google / xAI.
- **Markdown-zu-Klartext** für Vorlesen (`VoiceService.MarkdownZuKlartext`) und Satzende-Kürzung — 1:1 portierbar, gut getestet.
- **Chunking/Embeddings/Rerank**-Pipeline der Wissensbasis und der Folgefrage-Boost (`LetzteDokIdsJson`).
- **Preislogik** (USD je Modell, Tokens) für die Auswertung — Tabelle übernehmen und pflegbar machen (inkl. xAI-Bildpreise).
- **Upload-Limits & Fehlermeldungen** (klare deutsche Texte statt Stacktraces).
- **Screenshot-Werkzeug** (`bildschirmfoto.js`: Live-Vorschau → einfrieren → Bereich wählen) — in Tauri über native Screen-Capture-Permission.
- **Hintergrundmusik**-Logik (Vorbereiten/Starten/Stoppen mit Fades, Startmodus) — 1:1 nach TypeScript.
- **Teststil**: Fachlogik gegen Fakes (kein echter API-Aufruf), deutsche Testnamen, Szenarien wie Zeitzonen/Idempotenz.

## E. Zahlen als Orientierung für den Aufwand

| Bereich | Merkuly | Bewertung für die Portierung |
|---|---|---|
| Provider (OpenAI/Azure/Google) | ~1 400 Zeilen C# | mittel — klare REST-Aufrufe, gute Vorlage; + xAI neu |
| Chat/Sessions/Streaming | ~1 500 Zeilen C# + ~950 Zeilen View | mittel |
| Wissensbasis/RAG | ~1 300 Zeilen C# | mittel–hoch (Vektorsuche lokal) |
| Werkzeuge (PDF/OCR/…) | ~2 500 Zeilen C# + ~1 100 Zeilen View | hoch (native Ersatzbibliotheken, LibreOffice optional) |
| Voice/Voicestudio | ~1 800 Zeilen C# + ~900 Zeilen JS/View | mittel |
| Mailassistent | ~1 200 Zeilen C# | mittel (MSG-Parser vorhanden als npm) |
| Einstellungen/Auswertung | ~3 000 Zeilen C# + große Views | mittel — Auswertung wird neu gestaltet |
