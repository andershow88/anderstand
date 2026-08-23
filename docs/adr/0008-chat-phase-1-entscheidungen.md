# ADR 0008: Chat-Phase (1.1–1.10) — Entscheidungen

Status: akzeptiert · Datum: 2026-08-23

## Kontext

Phase 1 (Chat mit Bütti) brauchte mehrere Festlegungen, die docs/02–04 offen ließen.
Dieses ADR bündelt sie; Grundlage sind die Merkuly-Referenz und das Review der Phase 1.

## Entscheidungen

1. **Volltextsuche mit FTS5, Chat-Inhalte im Klartext.** `messages_fts` als external-content-
   Tabelle mit Triggern (Migration 0003), Tokenizer `unicode61 remove_diacritics 2`.
   Das setzt lesbare Inhalte voraus — Verschlüsselung wie in Merkuly (AES-GCM) würde FTS
   unmöglich machen. Arbeitsannahme zu Produktfrage 4: **Klartext reicht**, FileVault schützt
   die Platte; die App ist privat und lokal. *Falls der Nutzer doch Verschlüsselung will,
   muss FTS entfallen oder auf eine clientseitig gefilterte Suche umgestellt werden.*
2. **Anhänge als Dateien, nicht als BLOBs.** Bilder liegen unter
   `~/Library/Application Support/Anderstand/files/JJJJ/MM/`, die DB hält nur Metadaten
   (docs/02 §3). Beim Löschen eines Verlaufs löscht die App die Dateien mit
   (`anhang_loeschen`); zusätzlich ist für Aufgabe 7.2 ein Orphan-Sweep vorgesehen
   (Dateisystem gegen `attachments.pfad` abgleichen), falls Dateien je verwaisen.
3. **Gemini ohne Streaming.** Wie die Merkuly-Referenz nutzt der Adapter `generateContent`
   (eine Antwort als ein Delta). Leere Antworten (Safety-Block, MAX_TOKENS) sind Fehler mit
   deutscher Meldung, kein stiller Erfolg. HTTP 400 gilt nur bei `API_KEY_INVALID`/
   `UNAUTHENTICATED` im Fehlerbody als Key-Fehler.
4. **Datenschutz-Prüfer nicht blockierend.** Anders als Merkuly zeigt Anderstand einen
   Hinweis mit „Trotzdem senden" (abschaltbar, Setting `datenschutz.pruefer`). Statt
   Merkulys 1-s-Regex-Timeout wird die Prüfung auf die ersten 20 000 Zeichen begrenzt.
5. **Websuche nur mit OpenAI-Modellen.** Die Websuche läuft über die OpenAI-Responses-API
   (`web_search`-Tool); fremde Modellnamen lehnt sie ab. UI und `sendeNachricht` erzwingen das.
6. **Externe Links öffnen im Standardbrowser** über den Command `url_im_browser_oeffnen`
   (`/usr/bin/open`, nur http/https) — kein zusätzliches Opener-Plugin nötig; die WebView
   navigiert nie nach außen (Markdown- und Quellen-Links sind überschrieben).
7. **Abbruch-Vertrag der Provider.** Signal-Abbrüche werden überall als `AbortError`
   normalisiert (plugin-http liefert rohe Strings); nur echte Fehler erzeugen ein Fehlerbanner,
   Teilantworten werden beim Stopp gesichert.

## Konsequenzen

- Produktfrage 4 ist als Arbeitsannahme dokumentiert und dem Nutzer zur Bestätigung vorzulegen.
- Der Orphan-Sweep gehört verbindlich in Aufgabe 7.2 (System/Wartung).
