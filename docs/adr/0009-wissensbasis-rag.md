# ADR 0009: Wissensbasis/RAG (Phase 4) — Entscheidungen

Status: akzeptiert · Datum: 2026-08-23

## Kontext

Phase 4 portiert Merkulys Wissensbasis (Chunking, Embeddings, k-NN, RAG-Dialog) in die
lokale App. docs/02 sieht `documents`/`chunks` + sqlite-vec und eine `jobs`-Tabelle vor.

## Entscheidungen

1. **k-NN über `vec_distance_cosine`, kein vec0-Virtual-Table.** sqlite-vec (0.1.9, statisch
   gelinkt, Auto-Extension) rechnet die Kosinus-Distanz direkt in SQL; auch vec0 wäre nur
   Brute-Force ohne ANN-Index. Die normale `chunks`-Tabelle bleibt in Drizzle-Migrationen
   pflegbar, erlaubt freie JOINs/Updates und reicht laut Doku bis weit über 100 000 Vektoren.
   Ein Wechsel auf vec0 bleibt ohne Formatänderung möglich.
2. **Embeddings als JSON-Array-Text.** sqlite-vec akzeptiert TEXT-JSON direkt; die
   Tauri-IPC überträgt ohnehin JSON (BLOB-Bindings müsste der Proxy erst lernen). In
   Repository-Tests (node:sqlite) wird `vec_distance_cosine` als Custom-Function nachgebaut,
   sodass derselbe SQL-Pfad getestet wird.
3. **Chunking wortgetreu nach Merkuly**: 3200 Zeichen, 600 Overlap, Schnitt an der letzten
   Wortgrenze (200-Zeichen-Rückschau, nur oberhalb der halben Chunkgröße), Seitenschätzung
   linear über die Textposition. Embeddings ein Text pro Request mit Retry 2 s/5 s/10 s bei
   429/408/5xx/Netzfehler.
4. **Embedding-Anbieter: OpenAI, Azure OpenAI (klassisches Deployment-Schema), Google
   Gemini (`:embedContent`).** Gemini hat kein Merkuly-Vorbild (die Referenz kennt nur
   OpenAI/Azure), ist aber in docs/04 Aufgabe 4.2 gefordert. Der Cohere/Foundry-Sonderweg
   und der optionale Rerank sind bewusst verschoben (docs/04 nennt Rerank „optional";
   ohne Azure-Foundry-Zugang nicht sinnvoll testbar).
5. **Jobs laufen im Webview, Status in der DB.** Die `jobs`-Tabelle hält Typ, Status,
   Fortschritt (0–100), Meldung; AbortController leben nur im Speicher. Abbruch/Fehler
   räumt Teil-Chunks weg (halb indizierte Dokumente wären in der Suche irreführend);
   verwaiste „laufende" Jobs früherer Sitzungen werden beim Aufräumen als Fehler markiert.
6. **Folgefrage-Boost wie Merkuly, ohne LLM-Router.** Jede Folgefrage in einer Session mit
   gemerkten Dokument-Ids nutzt den Pool (Top-15) und ergänzt bis zu 2 Treffer aus den
   zuletzt genutzten Dokumenten (`sessions.letzte_dok_ids`). Merkulys LLM-Absichts-Router
   (neu/folgefrage/allgemein/live) ist bewusst weggelassen — Produktvereinfachung.
7. **Quellen ohne Link.** Quellen-Karten zeigen „Dateiname — ab Seite X"; ein Klick-Ziel
   gibt es lokal nicht (Originaldatei liegt unter files/). Der RAG-Systemprompt deklariert
   Quellen als DATEN (Prompt-Injection-Schutz) und verlangt ehrliches „weiß ich nicht".
8. **Kostenerfassung:** je Indexierung und je Frage-Embedding ein `request_log`-Eintrag
   (feature `wissensbasis`, Eingabe-Tokens summiert, Preis null — Embedding-Tarife folgen
   mit der Auswertung, falls gewünscht).

## Konsequenzen

- Sehr große Bestände (>100k Chunks) brauchen später ggf. vec0/BLOB-Kompaktierung.
- Rerank kann als `rerank()`-Adapter nachgerüstet werden (docs/02 §6 sieht ihn vor).
