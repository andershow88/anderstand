# ADR 0011: Voice, Mail, Handelsregister, System (Phasen 6–7.2) — Entscheidungen

Status: akzeptiert · Datum: 2026-08-23

## Entscheidungen

1. **TTS-Adapter wortgetreu nach Merkuly**: Azure Speech (SSML, `audio-24khz-96kbitrate-mono-mp3`),
   ElevenLabs (`/stream`, `eleven_multilingual_v2`), fish.audio (Modell `s1` als HTTP-Header).
   Antworten kommen als komplette MP3-Bytes (kein Streaming-Player) – bei Antwortlängen bis
   6000 Zeichen (Satzende-Kürzung wie die Referenz) ist die Wartezeit unkritisch.
2. **Hintergrundmusik als Zustandsautomat** (`SoundtrackAutomat`): exakt Merkulys voice.js
   (Fade-in 700 ms, Fade-out 600 ms, 40-ms-Schritte, Loop, Startmodi „stimme"/„klick",
   Autoplay-Fehler stören nie das Vorlesen). Lieder liegen als Dateien unter files/
   (docs/02 §3), nicht als DB-Blob wie in Merkuly.
3. **Diktat über das Azure Speech SDK im Webview** (docs/04 nennt es ausdrücklich als Option):
   npm-Paket statt CDN (CSP), kontinuierliche Erkennung mit Live-Transkript; der Key bleibt
   in Rust – `azure_speech_token` tauscht ihn gegen das 10-Minuten-Token. Mikrofonrecht über
   Info.plist (`NSMicrophoneUsageDescription`).
4. **Klon-Samples bleiben unter files/** – Grundlage für „Kopieren" zum jeweils anderen
   Anbieter (ElevenLabs ↔ fish.audio), wie Merkulys App_Data/voices.
5. **.msg-Import über `@kenjiuno/msgreader`** (docs/04) statt Merkulys 700-Zeilen-Eigenparser;
   Anhänge nur als Metadaten. Prompt-Injection-Härtung 1:1: Trenner-Neutralisierung,
   einzeilige Kopf-Felder, „DATENMATERIAL"-Klausel, 60k-Kontext-Cap. Mail-KI nutzt nur
   aktive Textmodelle OHNE Websuche; Antworten werden nicht gespeichert. Der Nutzername
   (für „meine Aufgaben") ist ein Setting, kein Login. Postfach-Anbindung bleibt offen
   (Produktfrage 2 – Arbeitsannahme: nur .msg-Import).
6. **Handelsregister** über openregister.de wie die Referenz (Autocomplete 1 Credit,
   Details 10/20, Gesellschafter 10 mit `best_available`-Pflicht); Firmen-Ids werden vor dem
   Pfadbau validiert; das Protokoll speichert nur Endpunkt und Dauer, nie Suchbegriffe.
7. **Backup = eine .db-Datei per `VACUUM INTO`** (docs/02: „Backup = Datei kopieren";
   konsistent trotz WAL). Restore legt die Datei als Kandidat ab und startet neu – der
   Tausch passiert VOR dem Öffnen der Datenbank. files/ (Anhänge, Musik, Samples) sind
   bewusst nicht Teil der Backup-Datei; die UI weist darauf hin.
8. **Orphan-Sweep** (aus ADR 0008): `verwaiste_dateien_loeschen` gleicht files/ gegen alle
   referenzierenden Tabellen ab (attachments, documents, bilder, voices, soundtracks).
9. **Update-Prüfung** gegen GitHub Releases (kein Updater-Plugin – privates Projekt,
   Download-Link genügt). System-Benachrichtigungen (Plugin, docs/02 §2) nur bei fertigen
   Jobs und nur, wenn die App im Hintergrund ist.

## Konsequenzen

- Vorlesen langer Antworten lädt erst komplett; ein Streaming-Player wäre ein späterer Ausbau.
- ElevenLabs-Voices-Liste nutzt v2 (`/v2/voices`) – v1 ist dort abgekündigt.
