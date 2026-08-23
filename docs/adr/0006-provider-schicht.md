# ADR 0006 · Provider-Schicht und OpenAI-Streaming

- **Status:** akzeptiert (Phase 0.6, 2026-08-23)
- **Kontext:** docs/02 §6: Provider-Interface nach Merkulys `IKiProvider`; docs/04 0.6: „HTTP-Schicht
  (plugin-http, Scope auf Anbieter-Hosts), Provider-Interface + OpenAI-Adapter mit Streaming" –
  Akzeptanz: `chat()` streamt Tokens in die Konsole, Fake-Provider für Tests.
- **Entscheidungen:**
  - **Schlanke eigene REST-Clients** statt Anbieter-SDKs (docs/02 §6 nennt beide Wege; eigene Clients
    vermeiden neue Abhängigkeiten und passen zu Merkulys Vorlage). HTTP läuft über das in 0.5
    registrierte `@tauri-apps/plugin-http` (Capability-Scope auf Anbieter-Hosts, CORS-frei).
  - **Interface `KiProvider`** (`src/core/provider/chat.ts`): `chat(nachrichten, optionen)` als
    `AsyncGenerator<ChatEreignis>` mit Ereignissen `delta` (Textstück) und `fertig`
    (`TokenVerbrauch { eingabe, ausgabe, cacheTreffer } | null`). Abbruch per `AbortSignal`
    (Stopp-Knopf, 1.2). `generateImage`/`embed`/… kommen mit ihren Aufgaben (3.1/4.2) dazu.
    Fehler als `ChatFehler` mit deutscher Meldung und HTTP-Status.
  - **SSE-Parser** eigenständig und UI-frei (`sse.ts`): puffert Zeilen und Multi-Byte-UTF-8 über
    Chunk-Grenzen (TextDecoder im Stream-Modus), unterstützt `event:`/mehrzeilige `data:`,
    ignoriert Heartbeats; getestet inkl. schräger Chunk-Grenzen.
  - **OpenAI-Adapter** (`openai.ts`): `POST /v1/chat/completions` mit `stream: true` und
    `stream_options: { include_usage: true }` (Verbrauch inkl. `cached_tokens` im letzten Chunk),
    `max_completion_tokens` statt des veralteten `max_tokens`. Injizierbares `fetch` und eine
    kurzlebige Key-Quelle (App: `keychain_get` unmittelbar vor dem Aufruf; Tests: Fakes) –
    der Key wird nie gehalten. HTTP-Fehler werden **ohne Antwort-Body** übersetzt (OpenAI-Fehlertexte
    enthalten den maskierten Key); bei Abbruch/Fehler wird der Stream gecancelt, damit der
    Rust-Request endet.
  - **FakeProvider** (`fake.ts`) streamt skriptbare Antworten und zeichnet Aufrufe auf – Grundlage
    aller Chat-Tests ohne API-Aufrufe (docs/04 Teststrategie).
  - **Dev-Konsolen-Haken** `window.buetti.chatTest(prompt[, modell[, mockUrl]])`: nur im Dev-Build
    (dynamischer Import hinter `import.meta.env.DEV`, nachweislich nicht im Produktions-Bundle).
    `mockUrl` erlaubt den Test gegen einen lokalen SSE-Mock ohne Key.
- **Akzeptanz belegt (E2E):** Im laufenden `tauri dev` streamte `chatTest` 13 Delta-Stücke in die
  Konsole (lokaler Mock im OpenAI-SSE-Format), Text korrekt zusammengesetzt, Verbrauch gemeldet.
  Unit-Tests: 24 (SSE-Parser inkl. flush-Randfälle, Adapter inkl. Fehler-/Abbruch-/Leak-Pfade, Fake).
- **Review-Härtungen (2026-08-23):** Bei HTTP-Fehlerstatus wird der Antwort-Body explizit gecancelt
  (sonst hält die Rust-Seite Response + Verbindung bis zum Webview-Ende); Transportfehler mitten im
  Strom werden in `ChatFehler` übersetzt, Signal-Abbrüche kanonisch als `AbortError` geworfen
  (Vertrag in `chat.ts`); HTTP 200 ohne SSE-Events gilt als Fehler; `flush()` liefert auch
  zeilenterminierte Restdaten.
- **Merkuly-Abgleich:** Request-Form entspricht der Referenz (AzureOpenAiProvider/XaiProvider als
  SSE-Vorlagen): `max_completion_tokens` mit Default 16000 (Reasoning-Tokens zehren vom Budget),
  `temperature` wird nur gesendet, wenn ausdrücklich gesetzt (gpt-5/o akzeptieren nur den Default),
  defekte SSE-Zwischenzeilen werden übersprungen, `usage` wird positionsunabhängig übernommen,
  `event: error`-Events beenden den Strom als Fehler. Abweichung: Fehler laufen als geworfene
  `ChatFehler` statt Merkulys Fehler-Done-Chunks (idiomatisch für Async-Generatoren).
- **Offen:** Bilder im `messages`-Format (1.5), Websuche über die Responses-API (1.6),
  weitere Adapter Azure/Gemini/Grok (1.4), Preislogik und `request_log` (0.7). Plugin-Abbrüche
  kommen als `Error("Request cancelled")` (kein `AbortError`) an; ein Inaktivitäts-Watchdog für
  hängende Streams (connectTimeout deckt nur den Verbindungsaufbau) kommt mit der Chat-Orchestrierung (1.2).
