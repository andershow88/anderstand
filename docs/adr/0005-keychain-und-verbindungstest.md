# ADR 0005 · Schlüsselbund und Verbindungstest

- **Status:** akzeptiert (Phase 0.5, 2026-08-23)
- **Kontext:** docs/02 §5: API-Keys ausschließlich im macOS-Schlüsselbund (Service „Anderstand",
  Account = Provider), nie in DB/Dateien/Logs; docs/04 0.5: Keychain-Commands + Einstellungen-Screen
  „Anbieter & Keys" mit Verbindungstest (OpenAI zuerst).
- **Entscheidungen:**
  - **Crates:** `keyring-core` 1.0 + `apple-native-keyring-store` 1.0 (Feature `keychain`, Login-Keychain) –
    das von den keyring-Autoren empfohlene Muster statt des Fassaden-Crates `keyring`. Store-Registrierung
    einmalig im Tauri-Setup. Tests laufen gegen `keyring_core::mock` (kein echter Schlüsselbund, serialisiert
    über eine Test-Sperre). Das „protected"-Modul (Data-Protection-Keychain) braucht Provisioning-Profile –
    für eine privat verteilte App ungeeignet.
  - **Dienstname** `Anderstand` (Release) bzw. `Anderstand-Dev` (Debug), Account = Provider-Id aus einer
    festen Liste (`openai`, `azure-openai`, `gemini`, `xai`, `elevenlabs`, `fishaudio`, `azure-speech`,
    `openregister`; identisch in Rust und `src/core/provider`). Unbekannte Provider werden abgewiesen;
    Fehlermeldungen enthalten nie den Key (Test).
  - **Commands:** `keychain_set/vorhanden/delete` für die UI (die UI erfährt nur, OB ein Key existiert)
    und `keychain_get` für die kurzlebige Übergabe an Anbieter-Aufrufe der TS-Adapter (0.6, docs/02 §3).
  - **Verbindungstest in Rust** (`provider_testen`): Keychain → `tauri_plugin_http::reqwest` →
    `GET https://api.openai.com/v1/models` (Bearer, 20-s-Timeout) → `{ok, status, dauer_ms, meldung}`.
    Der Key erreicht nie das Webview; Antwort-Bodys werden bewusst verworfen (OpenAI-Fehlertexte enthalten
    den maskierten Key). Statusbewertung deutsch (401/403 ungültig, 429 Rate-Limit, 5xx Serverfehler).
    Tests der anderen Anbieter folgen mit ihren Adaptern (1.4/6.x; Merkuly hatte für Voice/openregister keine).
  - **HTTP-Plugin** `tauri-plugin-http` 2.5.9 registriert; Capability-Scope auf die Anbieter-Hosts aus
    docs/05 §2 begrenzt (Azure-Ressourcen-Hosts als Wildcard-Subdomains). Für dynamische Azure-Endpoints
    wird der Scope in 1.4 nachgezogen.
  - **Einstellungen-Screen** (0.5-Ausbau): Karte je Anbieter mit Status-Badge, Passwortfeld
    (wird nach dem Speichern geleert, nie zurückgelesen), Löschen und – bei OpenAI – „Verbindung testen".
    Die `providers`-Tabelle (aktiviert, Azure-Endpoint/-Version, letzter Test; docs/02 §4) kommt mit dem
    Azure-Adapter in 1.4 – bis dahin gibt es keine zu persistierenden Provider-Einstellungen.
  - **Dev-Hinweis:** `tauri dev`-Binaries sind ad hoc signiert; macOS fragt nach einem Rebuild erneut nach
    Keychain-Zugriff (Tauri #8662). Betrifft nur Entwicklung, nicht die gebaute App.
- **Akzeptanz belegt (E2E):** Key über die UI gespeichert → im Schlüsselbund gefunden (`security`-CLI),
  Verbindungstest gegen die echte API (401 bei Test-Key), Key in DB/WAL/Logs/Quellcode nicht auffindbar.
