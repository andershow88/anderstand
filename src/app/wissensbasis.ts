// Wissensbasis-Service (4.1–4.3): Dokumente verwalten, Indexierung als abbrechbarer Job
// (Extraktion → Chunking → Embeddings), RAG-Dialog mit Quellen und Folgefrage-Boost.
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { invoke } from "@tauri-apps/api/core";
import { appDatenbank } from "./datenbank";
import { azureKonfiguration, chatProviderMitProtokoll, requestLogRepository } from "./ki";
import { aktivesModell } from "./chat-service";
import { ladePersona } from "./persona";
import { useChatStore } from "./chat-store";
import { sessionsRepository, VERLAEUFE_KEY } from "./verlaeufe";
import { modelleRepository } from "./modelle";
import { JOBS_KEY, jobAbbruchFreigeben, jobsRepository, registriereJobAbbruch } from "./jobs";
import { toast } from "sonner";
import { anhangLoeschen, anhangLesen, dateiSpeichern } from "@/lib/anhaenge";
import { jobBenachrichtigung } from "@/lib/benachrichtigung";
import { extrahiereText, type ExtraktionsErgebnis } from "@/core/dokumente/extraktion";
import { chunken, schaetzeSeite } from "@/core/rag/chunker";
import {
  AzureEmbeddings,
  GeminiEmbeddings,
  OpenAiEmbeddings,
  mitWiederholung,
  type EmbeddingProvider,
} from "@/core/rag/embeddings";
import {
  FOLGEFRAGE_POOL_TOP_K,
  RAG_TOP_K,
  baueRagSystemPrompt,
  parseDokIds,
  quellenAus,
  trimmeVerlauf,
  waehleMitBoost,
} from "@/core/rag/dialog";
import type { ChatNachricht } from "@/core/provider/chat";
import { ChunksRepository, DokumenteRepository } from "@/db/repositories/dokumente";
import type { DocumentRow, ModelRow } from "@/db/schema";

/** Ganze Dokumente indexieren: großzügiger Cap statt des Prompt-Caps der Dokumente-Seite. */
const MAX_INDEX_ZEICHEN = 2_000_000;

let dokRepo: DokumenteRepository | undefined;
let chunkRepo: ChunksRepository | undefined;

export function dokumenteRepository(): DokumenteRepository {
  dokRepo ??= new DokumenteRepository(appDatenbank());
  return dokRepo;
}

export function chunksRepository(): ChunksRepository {
  chunkRepo ??= new ChunksRepository(appDatenbank());
  return chunkRepo;
}

export const DOKUMENTE_KEY = ["wissensbasis", "dokumente"] as const;

export function useDokumente() {
  return useQuery({ queryKey: DOKUMENTE_KEY, queryFn: () => dokumenteRepository().liste() });
}

/** Aktives Embedding-Modell für die UI (null, wenn keins konfiguriert ist). */
export function useEmbeddingModell() {
  return useQuery({
    queryKey: ["wissensbasis", "embedding-modell"],
    queryFn: async () => {
      const alle = await modelleRepository().liste("embedding");
      return alle.find((m) => m.aktiv) ?? null;
    },
  });
}

/**
 * Start-Hygiene (einmal je App-Start): verwaiste „laufende" Jobs als Fehler markieren,
 * vom App-Ende unterbrochene Index-Läufe zurücksetzen (Teil-Chunks weg), Historie kürzen.
 */
export async function wissensbasisStartHygiene(): Promise<void> {
  await jobsRepository().verwaisteAufraeumen();
  await jobsRepository().historieKuerzen(50);
  for (const dokument of await dokumenteRepository().inIndexierung()) {
    await chunksRepository().loescheFuerDokument(dokument.id);
    await dokumenteRepository().setzeNeu(
      dokument.id,
      "Indexierung wurde beim Beenden der App unterbrochen – bitte neu indexieren.",
    );
  }
}

/** Läuft gerade eine Indexierung für dieses Dokument? (Guard gegen Doppel-Läufe.) */
const laufendeIndexLaeufe = new Set<number>();

/** Erstes aktives Embedding-Modell (Reihenfolge wie Merkuly); Fehler mit klarer Anleitung. */
export async function aktivesEmbeddingModell(): Promise<ModelRow> {
  const alle = await modelleRepository().liste("embedding");
  const aktiv = alle.find((m) => m.aktiv);
  if (!aktiv) {
    throw new Error(
      "Kein Embedding-Modell aktiv. Lege in Einstellungen → Modelle ein Embedding-Modell an (z. B. text-embedding-3-small).",
    );
  }
  return aktiv;
}

function keyQuelle(provider: string) {
  return () => invoke<string | null>("keychain_get", { provider });
}

export function embeddingProviderFuer(providerId: string): EmbeddingProvider {
  const f = (url: string, init: RequestInit) => tauriFetch(url, init);
  if (providerId === "openai") return new OpenAiEmbeddings(f, keyQuelle("openai"));
  if (providerId === "azure-openai") {
    return new AzureEmbeddings(f, keyQuelle("azure-openai"), azureKonfiguration);
  }
  if (providerId === "gemini") return new GeminiEmbeddings(f, keyQuelle("gemini"));
  throw new Error(`Der Anbieter „${providerId}" unterstützt keine Embeddings.`);
}

async function logEmbedding(
  provider: string,
  modell: string,
  erfolg: boolean,
  tokens: number | null,
  dauerMs: number,
): Promise<void> {
  await requestLogRepository()
    .eintragen({
      zeitpunkt: new Date(),
      feature: "wissensbasis",
      provider,
      modell,
      erfolg,
      tokensEingabe: tokens,
      tokensAusgabe: null,
      tokensCache: null,
      preisUsd: null,
      dauerMs,
    })
    .catch(() => {});
}

async function invalidieren(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: DOKUMENTE_KEY });
  await queryClient.invalidateQueries({ queryKey: JOBS_KEY });
}

/**
 * Nimmt eine Datei in die Wissensbasis auf: Datei unter files/ sichern, Metadaten anlegen,
 * Indexierung als Hintergrundjob starten. Wirft bei nicht unterstütztem Typ/zu großer Datei.
 */
export async function dokumentHinzufuegen(
  queryClient: QueryClient,
  datei: { name: string; bytes: Uint8Array },
  beschreibung: string | null = null,
): Promise<number> {
  // Extraktion früh validieren (Typ/Größe), damit der Fehler synchron beim Upload landet
  const probe = await extrahiereText(datei.name, datei.bytes, MAX_INDEX_ZEICHEN);
  const pfad = await dateiSpeichern(datei.name, datei.bytes);
  const dokumentId = await dokumenteRepository().anlegen({
    dateiname: datei.name,
    mime: null,
    groesseBytes: datei.bytes.byteLength,
    seiten: probe.pdfSeiten,
    beschreibung,
    pfad,
  });
  await invalidieren(queryClient);
  // Extrakt der Validierung wiederverwenden – große PDFs nicht zweimal parsen
  indexieren(queryClient, dokumentId, probe).catch((fehler: unknown) => {
    toast.error(fehler instanceof Error ? fehler.message : "Indexierung konnte nicht starten.");
  });
  return dokumentId;
}

/** Startet die (Re-)Indexierung als abbrechbaren Job; läuft asynchron weiter. */
export async function indexieren(
  queryClient: QueryClient,
  dokumentId: number,
  vorabExtrakt?: ExtraktionsErgebnis,
): Promise<void> {
  const dokument = await dokumenteRepository().nachId(dokumentId);
  if (!dokument) throw new Error("Dokument nicht gefunden.");
  if (laufendeIndexLaeufe.has(dokumentId)) {
    throw new Error("Für dieses Dokument läuft bereits eine Indexierung.");
  }
  laufendeIndexLaeufe.add(dokumentId);
  try {
    await indexLauf(queryClient, dokumentId, dokument, vorabExtrakt);
  } finally {
    // Guard IMMER freigeben – sonst bliebe das Dokument bis zum Neustart „in Arbeit"
    laufendeIndexLaeufe.delete(dokumentId);
  }
}

async function indexLauf(
  queryClient: QueryClient,
  dokumentId: number,
  dokument: DocumentRow,
  vorabExtrakt: ExtraktionsErgebnis | undefined,
): Promise<void> {
  const dokumente = dokumenteRepository();
  const chunksRepo = chunksRepository();
  const jobs = jobsRepository();

  // Während des Laufs raus aus der Suche – halb ersetzte Bestände wären irreführend
  await dokumente.setzeIndexierung(dokumentId);
  const jobId = await jobs.anlegen("wissensbasis-index", dokument.dateiname, String(dokumentId));
  const controller = new AbortController();
  registriereJobAbbruch(jobId, controller);
  await invalidieren(queryClient);

  const start = Date.now();
  let tokensSumme = 0;
  let modellName = "";
  let providerId = "";
  let geschafft = 0;
  try {
    const modell = await aktivesEmbeddingModell();
    modellName = modell.technischerName;
    providerId = modell.provider;
    const provider = embeddingProviderFuer(modell.provider);

    const extrakt =
      vorabExtrakt ??
      (await extrahiereText(
        dokument.dateiname,
        await anhangLesen(dokument.pfad),
        MAX_INDEX_ZEICHEN,
      ));
    const teile = chunken(extrakt.text);
    if (teile.length === 0) throw new Error("Das Dokument enthält keinen extrahierbaren Text.");

    // Reindex ersetzt den Bestand (Merkuly-Muster)
    await chunksRepo.loescheFuerDokument(dokumentId);
    for (const [i, teil] of teile.entries()) {
      if (controller.signal.aborted) throw new DOMException("Abgebrochen", "AbortError");
      const ergebnis = await mitWiederholung(
        () => provider.embed(teil.text, modell.technischerName, controller.signal),
        controller.signal,
      );
      tokensSumme += ergebnis.tokens ?? 0;
      await chunksRepo.anhaengen(dokumentId, {
        chunkIndex: i,
        seiteVon: schaetzeSeite(teil.startIndex, extrakt.zeichen, extrakt.pdfSeiten),
        inhalt: teil.text,
        embedding: ergebnis.vektor,
      });
      geschafft = i + 1;
      await jobs.fortschritt(
        jobId,
        (geschafft / teile.length) * 100,
        `${dokument.dateiname} – Chunk ${geschafft} von ${teile.length}`,
      );
    }

    await dokumente.setzeIndiziert(dokumentId, teile.length, modell.technischerName);
    await jobs.abschliessen(jobId, "fertig");
    toast.success(`„${dokument.dateiname}" ist indiziert (${teile.length} Chunks).`);
    void jobBenachrichtigung("Wissensbasis", `„${dokument.dateiname}" ist fertig indiziert.`);
    await logEmbedding(providerId, modellName, true, tokensSumme, Date.now() - start);
  } catch (fehler) {
    const abgebrochen =
      controller.signal.aborted || (fehler instanceof DOMException && fehler.name === "AbortError");
    // Teilstände nicht stehen lassen – halb indizierte Dokumente wären in der Suche irreführend
    await chunksRepo.loescheFuerDokument(dokumentId).catch(() => {});
    if (abgebrochen) {
      await dokumente.setzeNeu(dokumentId, "Indexierung abgebrochen.");
      await jobs.abschliessen(jobId, "abgebrochen", "Vom Nutzer abgebrochen.");
    } else {
      const meldung =
        fehler instanceof Error ? fehler.message : "Unbekannter Fehler bei der Indexierung.";
      // Die Teil-Chunks wurden gerade gelöscht – chunkAnzahl ehrlich auf 0
      await dokumente.setzeFehler(
        dokumentId,
        `Embedding nach Chunk ${geschafft} fehlgeschlagen: ${meldung}`,
        0,
      );
      await jobs.abschliessen(jobId, "fehler", meldung);
      toast.error(`Indexierung von „${dokument.dateiname}" fehlgeschlagen.`);
      void jobBenachrichtigung(
        "Wissensbasis",
        `Indexierung von „${dokument.dateiname}" fehlgeschlagen.`,
      );
    }
    if (modellName) {
      await logEmbedding(providerId, modellName, false, tokensSumme, Date.now() - start);
    }
  } finally {
    jobAbbruchFreigeben(jobId);
    await invalidieren(queryClient);
  }
}

/** Löscht Dokument samt Chunks (Cascade) und der Originaldatei unter files/. */
export async function dokumentLoeschen(
  queryClient: QueryClient,
  dokumentId: number,
): Promise<void> {
  const dokument = await dokumenteRepository().nachId(dokumentId);
  if (!dokument) return;
  // Erst die DB (sichtbarer Zustand), dann die Datei – ein Dateifehler hinterlässt
  // höchstens eine Waise für den Orphan-Sweep, nie einen kaputten Eintrag
  await dokumenteRepository().loeschen(dokumentId);
  await anhangLoeschen(dokument.pfad).catch(() => {});
  await invalidieren(queryClient);
}

export interface FrageErgebnis {
  sessionId: number;
}

/**
 * Wissensbasis-Frage (4.3): Frage embedden, Chunks suchen (mit Folgefrage-Boost über die
 * zuletzt genutzten Dokumente), Antwort mit RAG-Systemprompt streamen, Quellen persistieren.
 */
export async function wissensbasisFrage(
  queryClient: QueryClient,
  sessionId: number | null,
  frage: string,
  onSessionErstellt?: (id: number) => void,
): Promise<FrageErgebnis> {
  const inhalt = frage.trim();
  if (!inhalt) throw new Error("Leere Frage.");
  if (useChatStore.getState().laufend) throw new Error("Es läuft bereits eine Antwort.");

  const repo = sessionsRepository();
  const store = useChatStore.getState();
  const { technischerName: chatModell, provider: chatProviderId } = await aktivesModell();
  const embeddingModell = await aktivesEmbeddingModell();
  const embeddings = embeddingProviderFuer(embeddingModell.provider);

  const id = sessionId ?? (await repo.erstellen("wissensbasis", inhalt));
  if (sessionId === null) onSessionErstellt?.(id);
  const session = await repo.nachId(id);

  // Frage-Embedding VOR dem Persistieren: scheitert es, bleibt keine Duplikat-Frage zurück
  const frageStart = Date.now();
  const frageVektor = await mitWiederholung(() =>
    embeddings.embed(inhalt, embeddingModell.technischerName),
  );
  await repo.nachrichtAnhaengen(id, { rolle: "user", inhalt });
  await queryClient.invalidateQueries({ queryKey: VERLAEUFE_KEY });
  await queryClient.invalidateQueries({ queryKey: ["nachrichten", id] });
  await logEmbedding(
    embeddingModell.provider,
    embeddingModell.technischerName,
    true,
    frageVektor.tokens,
    Date.now() - frageStart,
  );
  const letzteDokIds = parseDokIds(session?.letzteDokIds ?? null);
  const istFolgefrage = sessionId !== null && letzteDokIds.length > 0;
  const treffer = istFolgefrage
    ? waehleMitBoost(
        await chunksRepository().suche(
          frageVektor.vektor,
          FOLGEFRAGE_POOL_TOP_K,
          embeddingModell.technischerName,
        ),
        letzteDokIds,
      )
    : await chunksRepository().suche(
        frageVektor.vektor,
        RAG_TOP_K,
        embeddingModell.technischerName,
      );

  if (treffer.length === 0) {
    // Wie die Referenz: fester Hinweis statt einer geratenen Antwort
    await repo.nachrichtAnhaengen(id, {
      rolle: "assistant",
      inhalt:
        "In der Wissensbasis wurde nichts Passendes gefunden. Lade passende Dokumente hoch oder formuliere die Frage anders.",
    });
    await queryClient.invalidateQueries({ queryKey: ["nachrichten", id] });
    return { sessionId: id };
  }

  const persona = await ladePersona();
  const verlauf = await repo.nachrichten(id);
  const nachrichten: ChatNachricht[] = [
    { rolle: "system", inhalt: baueRagSystemPrompt(persona.systemprompt, treffer) },
    ...trimmeVerlauf(
      verlauf.map((n) => ({ rolle: n.rolle as ChatNachricht["rolle"], inhalt: n.inhalt })),
    ),
  ];

  const controller = new AbortController();
  store.starte(id, () => controller.abort());
  const provider = chatProviderMitProtokoll(chatProviderId, "wissensbasis");
  const quellen = quellenAus(treffer);
  let antwort = "";
  try {
    for await (const ereignis of provider.chat(nachrichten, {
      modell: chatModell,
      signal: controller.signal,
    })) {
      if (ereignis.art === "delta") {
        antwort += ereignis.text;
        useChatStore.getState().delta(ereignis.text);
      } else {
        await repo.nachrichtAnhaengen(id, {
          rolle: "assistant",
          inhalt: antwort,
          modell: chatModell,
          provider: provider.id,
          tokensEingabe: ereignis.verbrauch?.eingabe ?? null,
          tokensAusgabe: ereignis.verbrauch?.ausgabe ?? null,
          tokensCache: ereignis.verbrauch?.cacheTreffer ?? null,
          preisUsd: null,
          quellen: JSON.stringify(quellen),
        });
        await repo.setzeLetzteDokIds(id, [...new Set(treffer.map((t) => t.documentId))]);
      }
    }
  } catch (fehler) {
    const abgebrochen = fehler instanceof DOMException && fehler.name === "AbortError";
    if (antwort.trim()) {
      await repo.nachrichtAnhaengen(id, {
        rolle: "assistant",
        inhalt: antwort,
        modell: chatModell,
        provider: provider.id,
        quellen: JSON.stringify(quellen),
      });
    }
    if (!abgebrochen) {
      useChatStore
        .getState()
        .setFehler(fehler instanceof Error ? fehler.message : "Unbekannter Fehler.");
    }
  } finally {
    useChatStore.getState().beende();
    await queryClient.invalidateQueries({ queryKey: ["nachrichten", id] });
    await queryClient.invalidateQueries({ queryKey: VERLAEUFE_KEY });
  }
  return { sessionId: id };
}
