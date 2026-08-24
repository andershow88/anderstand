# Changelog

Alle nennenswerten Änderungen an Anderstand. Das Format folgt
[Keep a Changelog](https://keepachangelog.com/de/), die Versionierung SemVer.

## [1.0.1] – 2026-08-24

### Behoben

- Modellverwaltung: Derselbe technische Modellname ist jetzt bei verschiedenen
  Anbietern erlaubt (z. B. OpenAI mit Websuche und Azure OpenAI für den Chat).
  Auswahl und Standardmodell laufen über die Modell-ID; Duplikate werden nur noch
  innerhalb eines Anbieters mit verständlicher Meldung abgelehnt.

## [1.0.0] – 2026-08-23

Erste vollständige Version – der lokale Nachfolger von Merkuly mit dem
KI-Assistenten **Bütti**.

### Chat & KI (Phase 1)

- Chat mit Streaming-Antworten, Stopp-Knopf und Kosten-Pille je Antwort;
  Anbieter: OpenAI, Azure OpenAI, Google Gemini, xAI/Grok (Keys im macOS-Schlüsselbund).
- Verläufe je Kanal mit Volltextsuche (FTS5), Umbenennen, Export (JSON/CSV), Löschen.
- Modellverwaltung mit Vorschlägen, Vision-/Websuche-Schaltern und Standardmodell.
- Bild-Anhänge (Datei, Einfügen, Bildschirmfoto), Websuche mit Quellen-Karten,
  Bütti-Persona, Prompt-Vorlagen mit /-Schnellzugriff, Datenschutz-Prüfer (abschaltbar).

### Dokumente, URL & Export (Phase 2)

- Dokument-Analyse (PDF, DOCX, TXT, Markdown) mit Folgefragen.
- URL-Zusammenfassung mit strengem SSRF-Schutz (privates Netz, DNS-Pinning, 2-MB-Cap).

### Bildstudio & Witz (Phase 3)

- Bilder generieren/bearbeiten (OpenAI, xAI, Gemini) mit Galerie und Export.
- Witz des Tages mit Folgerunden.

### Wissensbasis (Phase 4)

- Dokumente hochladen und indexieren (Chunking, Embeddings über OpenAI/Azure/Gemini,
  sqlite-vec-K-NN), abbrechbare Index-Jobs mit Fortschritt.
- Fragen mit Quellenangaben (Dateiname + Seite) und Folgefrage-Boost.

### Werkzeuge (Phase 5)

- PDF: zusammenführen, Seiten extrahieren/löschen/drehen/aufteilen, Metadaten,
  Wasserzeichen, Bilder↔PDF (ZIP), komprimieren (Ghostscript),
  verschlüsseln/entschlüsseln (qpdf, AES-256).
- OCR über macOS Vision (Deutsch/Englisch, lokal) und „durchsuchbares PDF".
- Office↔PDF und PDF/A-2 über installiertes LibreOffice.
- KI-Stichpunkte, QR-Codes, Datei-Hashes (MD5/SHA), Passwort-Generator.

### Voice, Mail & Handelsregister (Phase 6)

- Vorlesen (Azure Speech, ElevenLabs, fish.audio) mit Standardstimme und
  Hintergrundmusik je Stimme (Lautstärke, Startmodus, Vorhören).
- Diktat mit Live-Transkript (Azure Speech) in allen Eingaben.
- Voicestudio: Stimmen klonen, kopieren, löschen, Text vertonen mit MP3-Download.
- Mailassistent: .msg-Import, Zusammenfassung, „meine Aufgaben", freie Analyse,
  Antwortentwurf (ohne Websuche-Modelle, Antworten werden nicht gespeichert).
- Handelsregister-Suche über openregister.de mit Credits-Anzeige.

### Auswertung & System (Phase 7)

- Auswertung im ccusage-Stil: KPIs, Kosten je Tag, Tabellen nach Modell/Funktion
  mit Drill-down, Monatsbudget, CSV-Export.
- System: Datenbank-Backup/-Restore, Aufräumen (verwaiste Dateien, Protokoll-Retention),
  Update-Prüfung, Anfrage-Protokoll.
