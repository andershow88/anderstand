# ADR 0007 · Anfrage-Protokoll und Preislogik

- **Status:** akzeptiert (Phase 0.7, 2026-08-23)
- **Kontext:** docs/04 0.7: „request_log + Preislogik (Tabelle aus Merkuly übernommen)" – Akzeptanz:
  „jede Anfrage erzeugt eine Log-Zeile mit Tokens/Preis". docs/02 §4 definiert die Tabelle
  (Zeitpunkt, Feature, Provider, Modell, Tokens in/out/cache, Preis, Dauer, Erfolg).
- **Entscheidungen:**
  - **Tabelle `request_log`** (Migration `0001_request-log`): bewusst **ohne Anfrage-/Antwort-Inhalte**
    (Merkulys AiRequestLog-Muster, E2E geprüft); Indizes auf (feature, zeitpunkt) und (modell) für die
    Auswertung (7.1). Feature-Werte als stabile Strings (chat, witz, dokument, url, bild, websuche,
    wissensbasis, mail, voice, register) statt Merkulys Enum-Zahlen.
  - **Preistabelle wortgetreu aus Merkuly** (`src/core/pricing/preise.ts`): alle Texttarife der vier
    Provider (OpenAI/Azure/xAI/Gemini, USD je 1 Mio. Tokens) in einer Tabelle; Zuordnung über den
    **längsten Präfix-Treffer** (xAI-Muster, deckt `-latest`/Snapshots ab); **Cache-Rabatt nur, wo
    Merkuly einen kennt** (Azure `cacheInputUsd`, gedeckelt auf die Eingabe), sonst Eingabepreis;
    unbekanntes Modell → `null` (keine Kennzahl statt falscher Zahl), 0 Tokens → 0; Rundung auf
    6 Nachkommastellen (Azure-Muster; JS-number statt decimal ist bei diesen Beträgen unkritisch).
    Bildpreise folgen mit dem Bildstudio (3.1). Pflegbare Preise je Modell (models-Tabelle) kommen mit 1.3.
  - **Protokoll als Provider-Wrapper** (`mitProtokoll` in `src/core/provider/protokoll.ts`, UI-frei):
    umhüllt einen `KiProvider`, misst Dauer, berechnet den Preis aus dem fertig-Ereignis und schreibt
    genau eine Zeile über eine **injizierbare Senke** (auch bei Konsument-break: finales Schreiben im finally) (App: `RequestLogRepository`; Tests: Fake).
    Fehler → Zeile mit `erfolg=false` ohne Tokens, dann weiterwerfen; **Senken-Fehler brechen den
    Chat nie ab** (Merkuly-Muster). Uhr injizierbar (deterministische Tests).
  - **Verdrahtung:** `openaiProviderMitProtokoll(feature)` in `src/app/ki.ts`; der Dev-Konsolen-Haken
    protokolliert beide Pfade (echt und Mock).
- **Akzeptanz belegt (E2E):** Zwei `chatTest`-Aufrufe im `tauri dev` erzeugten zwei `request_log`-Zeilen
  (Tokens 9/13, Preis 0,000141 USD korrekt gerechnet; unbekanntes Modell → Preis NULL); kein
  Prompt-Inhalt in der DB. Unit-Tests: 7 Preise, 4 Protokoll, 2 Repository.
- **Offen:** Voice-/Register-Protokolle folgen mit 6.x; Budget-Warnung mit 7.1.
