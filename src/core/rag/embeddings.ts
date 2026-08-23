// Embedding-Adapter (4.2): OpenAI, Azure OpenAI und Google Gemini – schlanke REST-Clients
// nach dem Muster der Chat-Adapter. Ein Text pro Aufruf (wie Merkuly), Retry übernimmt
// mitWiederholung (429/408/5xx/Netzfehler, Backoff 2 s/5 s/10 s).
import { ChatFehler } from "../provider/chat";
import { abbruchFehler, fehlerMeldung, type FetchFn, type KeyQuelle } from "../provider/openai";
import type { ProviderId } from "../provider/provider";

export interface EmbeddingErgebnis {
  vektor: number[];
  /** Eingabe-Tokens laut Anbieter (Gemini liefert keine). */
  tokens: number | null;
}

export interface EmbeddingProvider {
  readonly id: ProviderId;
  embed(text: string, modell: string, signal?: AbortSignal): Promise<EmbeddingErgebnis>;
}

/** Wartezeit, die ein Abbruch sofort beendet – kein 10-s-Nachlauf nach dem Stopp. */
export function abbrechbarWarten(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((erfolg) => {
    if (signal?.aborted) {
      erfolg();
      return;
    }
    const timer = setTimeout(fertig, ms);
    function fertig() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", fertig);
      erfolg();
    }
    signal?.addEventListener("abort", fertig, { once: true });
  });
}

/** Feste Backoff-Delays der Referenz: 1 Versuch + 3 Wiederholungen. */
export const RETRY_DELAYS_MS = [0, 2000, 5000, 10_000];

function istTransient(fehler: unknown): boolean {
  if (!(fehler instanceof ChatFehler)) return false;
  const status = fehler.status;
  // Netzfehler (ohne Status), Rate-Limit, Timeout und Serverfehler sind vorübergehend
  return status == null || status === 429 || status === 408 || status >= 500;
}

/** Führt fn mit Merkulys Retry-Schema aus; nur transiente Fehler werden wiederholt. */
export async function mitWiederholung<T>(
  fn: () => Promise<T>,
  signal?: AbortSignal,
  warte: (ms: number, signal?: AbortSignal) => Promise<void> = abbrechbarWarten,
): Promise<T> {
  let letzter: unknown;
  for (const delay of RETRY_DELAYS_MS) {
    if (signal?.aborted) throw abbruchFehler(signal);
    if (delay > 0) await warte(delay, signal);
    if (signal?.aborted) throw abbruchFehler(signal);
    try {
      return await fn();
    } catch (fehler) {
      if (signal?.aborted) throw abbruchFehler(signal);
      if (!istTransient(fehler)) throw fehler;
      letzter = fehler;
    }
  }
  throw letzter;
}

interface OpenAiEmbeddingAntwort {
  data?: { embedding?: number[] }[];
  usage?: { prompt_tokens?: number };
}

async function parseVektor(
  antwort: Response,
  anbieterName: string,
  signal?: AbortSignal,
): Promise<EmbeddingErgebnis> {
  if (!antwort.ok) {
    await antwort.body?.cancel().catch(() => {});
    throw new ChatFehler(fehlerMeldung(antwort.status, anbieterName), antwort.status);
  }
  let daten: OpenAiEmbeddingAntwort;
  try {
    daten = (await antwort.json()) as OpenAiEmbeddingAntwort;
  } catch {
    if (signal?.aborted) throw abbruchFehler(signal);
    throw new ChatFehler(`${anbieterName} hat eine unlesbare Antwort geliefert.`);
  }
  const vektor = daten.data?.[0]?.embedding;
  if (!vektor || vektor.length === 0) {
    throw new ChatFehler(`${anbieterName} hat keinen Embedding-Vektor geliefert.`);
  }
  return { vektor, tokens: daten.usage?.prompt_tokens ?? null };
}

export const OPENAI_EMBEDDINGS_URL = "https://api.openai.com/v1/embeddings";

export class OpenAiEmbeddings implements EmbeddingProvider {
  readonly id: ProviderId = "openai";

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly url: string = OPENAI_EMBEDDINGS_URL,
  ) {}

  async embed(text: string, modell: string, signal?: AbortSignal): Promise<EmbeddingErgebnis> {
    const key = await this.keyQuelle();
    if (!key) {
      throw new ChatFehler(
        "Für OpenAI ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).",
      );
    }
    let antwort: Response;
    try {
      antwort = await this.fetchFn(this.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key.trim()}` },
        body: JSON.stringify({ model: modell, input: text }),
        signal,
      });
    } catch {
      if (signal?.aborted) throw abbruchFehler(signal);
      throw new ChatFehler("OpenAI ist nicht erreichbar – bitte Internetverbindung prüfen.");
    }
    return parseVektor(antwort, "OpenAI", signal);
  }
}

export class AzureEmbeddings implements EmbeddingProvider {
  readonly id: ProviderId = "azure-openai";

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly konfiguration: () => Promise<{ endpoint: string | null; apiVersion: string }>,
  ) {}

  async embed(text: string, modell: string, signal?: AbortSignal): Promise<EmbeddingErgebnis> {
    const key = await this.keyQuelle();
    if (!key) {
      throw new ChatFehler(
        "Für Azure OpenAI ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).",
      );
    }
    const { endpoint, apiVersion } = await this.konfiguration();
    if (!endpoint) {
      throw new ChatFehler(
        "Für Azure OpenAI fehlt der Endpoint (Einstellungen → Anbieter & Keys → Azure OpenAI).",
      );
    }
    // Klassisches Azure-Schema: Deployment-Name im Pfad, kein model im Body (Merkuly)
    const url = `${endpoint.replace(/\/+$/, "")}/openai/deployments/${encodeURIComponent(
      modell,
    )}/embeddings?api-version=${encodeURIComponent(apiVersion)}`;
    let antwort: Response;
    try {
      antwort = await this.fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "api-key": key.trim() },
        body: JSON.stringify({ input: text }),
        signal,
      });
    } catch {
      if (signal?.aborted) throw abbruchFehler(signal);
      throw new ChatFehler("Azure OpenAI ist nicht erreichbar – bitte Internetverbindung prüfen.");
    }
    return parseVektor(antwort, "Azure OpenAI", signal);
  }
}

export const GEMINI_EMBED_BASIS_URL = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiEmbeddingAntwort {
  embedding?: { values?: number[] };
}

export class GeminiEmbeddings implements EmbeddingProvider {
  readonly id: ProviderId = "gemini";

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl: string = GEMINI_EMBED_BASIS_URL,
  ) {}

  async embed(text: string, modell: string, signal?: AbortSignal): Promise<EmbeddingErgebnis> {
    const key = await this.keyQuelle();
    if (!key) {
      throw new ChatFehler(
        "Für Google Gemini ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).",
      );
    }
    let antwort: Response;
    try {
      antwort = await this.fetchFn(`${this.basisUrl}/${encodeURIComponent(modell)}:embedContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key.trim() },
        body: JSON.stringify({ content: { parts: [{ text }] } }),
        signal,
      });
    } catch {
      if (signal?.aborted) throw abbruchFehler(signal);
      throw new ChatFehler("Google Gemini ist nicht erreichbar – bitte Internetverbindung prüfen.");
    }
    if (!antwort.ok) {
      await antwort.body?.cancel().catch(() => {});
      throw new ChatFehler(fehlerMeldung(antwort.status, "Google Gemini"), antwort.status);
    }
    let daten: GeminiEmbeddingAntwort;
    try {
      daten = (await antwort.json()) as GeminiEmbeddingAntwort;
    } catch {
      if (signal?.aborted) throw abbruchFehler(signal);
      throw new ChatFehler("Google Gemini hat eine unlesbare Antwort geliefert.");
    }
    const vektor = daten.embedding?.values;
    if (!vektor || vektor.length === 0) {
      throw new ChatFehler("Google Gemini hat keinen Embedding-Vektor geliefert.");
    }
    return { vektor, tokens: null };
  }
}
