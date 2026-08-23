// Chat-Typen und Provider-Interface (UI-frei), nach Merkulys IKiProvider (docs/02 §6).
// 0.6 implementiert chat(); Bilder/Websuche/Bildgenerierung/Embeddings folgen mit ihren Aufgaben.
import type { ProviderId } from "./provider";

export type ChatRolle = "system" | "user" | "assistant";

/** Bild für den aktuellen Aufruf (nach Merkuly nur die neue Nachricht, nie der Verlauf). */
export interface ChatBild {
  mime: string;
  base64: string;
}

export interface ChatNachricht {
  rolle: ChatRolle;
  inhalt: string;
  bilder?: readonly ChatBild[];
}

export interface ChatOptionen {
  /** Technischer Modellname (z. B. "gpt-4.1-mini"). */
  modell: string;
  temperature?: number;
  maxTokens?: number;
  /** Abbruch über AbortController (Stopp-Knopf im Chat). */
  signal?: AbortSignal;
}

export interface TokenVerbrauch {
  eingabe: number;
  ausgabe: number;
  /** Aus dem Prompt-Cache bediente Eingabe-Tokens (Teilmenge von `eingabe`). */
  cacheTreffer: number;
}

/** Quelle einer Websuche-/RAG-Antwort. */
export interface Quelle {
  titel: string;
  url: string;
}

/** Ereignisse eines laufenden Chat-Aufrufs, in Reihenfolge des Streams. */
export type ChatEreignis =
  | { art: "delta"; text: string }
  | { art: "fertig"; verbrauch: TokenVerbrauch | null; quellen?: Quelle[] };

export interface KiProvider {
  id: ProviderId;
  /**
   * Streamt die Antwort als Folge von Ereignissen.
   * Vertrag: Anbieter-/Netzfehler werden als `ChatFehler` geworfen; ein Abbruch über
   * `optionen.signal` als `AbortError` (DOMException) bzw. als `signal.reason`.
   */
  chat(nachrichten: readonly ChatNachricht[], optionen: ChatOptionen): AsyncGenerator<ChatEreignis>;
}

/** Anbieter-Fehler mit verständlicher deutscher Meldung; `status` ist der HTTP-Status, falls vorhanden. */
export class ChatFehler extends Error {
  constructor(
    meldung: string,
    public readonly status: number | null = null,
  ) {
    super(meldung);
    this.name = "ChatFehler";
  }
}

/** Sammelt einen kompletten Stream ein (Tests, kleine Aufrufe ohne UI-Streaming). */
export async function chatKomplett(
  provider: KiProvider,
  nachrichten: readonly ChatNachricht[],
  optionen: ChatOptionen,
): Promise<{ text: string; verbrauch: TokenVerbrauch | null }> {
  let text = "";
  let verbrauch: TokenVerbrauch | null = null;
  for await (const ereignis of provider.chat(nachrichten, optionen)) {
    if (ereignis.art === "delta") text += ereignis.text;
    else verbrauch = ereignis.verbrauch;
  }
  return { text, verbrauch };
}
