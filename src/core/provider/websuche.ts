// Websuche (1.6) nach Merkulys OpenAI-Responses-Pfad: POST /v1/responses mit web_search-Tool,
// nicht gestreamt – Antwort als ein Delta, Quellen aus url_citation-Annotations (URL-dedupliziert).
import {
  ChatFehler,
  type ChatEreignis,
  type ChatNachricht,
  type ChatOptionen,
  type KiProvider,
  type Quelle,
} from "./chat";
import { abbruchFehler, fehlerMeldung, type FetchFn, type KeyQuelle } from "./openai";
import type { ProviderId } from "./provider";

export const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

interface ResponsesAntwort {
  output_text?: string;
  output?: {
    type?: string;
    content?: {
      type?: string;
      text?: string;
      annotations?: { type?: string; url?: string; title?: string }[];
    }[];
  }[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
  };
}

/** Text und Quellen aus einer Responses-Antwort ziehen (reine Funktion, getestet). */
export function extrahiereAntwort(daten: ResponsesAntwort): { text: string; quellen: Quelle[] } {
  const quellen: Quelle[] = [];
  const gesehen = new Set<string>();
  // Bevorzugt das Top-Level-Feld; sonst ALLE output_text-Teile konkatenieren,
  // damit mehrteilige Antworten nicht nach dem ersten Teil abgeschnitten werden.
  const topLevel = daten.output_text ?? "";
  let text = topLevel;
  for (const item of daten.output ?? []) {
    // reasoning/web_search_call überspringen – nur message-Items tragen die Antwort
    if (item.type !== "message") continue;
    for (const teil of item.content ?? []) {
      if (!topLevel && teil.type === "output_text" && teil.text) text += teil.text;
      for (const a of teil.annotations ?? []) {
        if (a.type === "url_citation" && a.url) {
          const schluessel = a.url.toLowerCase();
          if (!gesehen.has(schluessel)) {
            gesehen.add(schluessel);
            quellen.push({ titel: a.title?.trim() || a.url, url: a.url });
          }
        }
      }
    }
  }
  return { text, quellen };
}

export class OpenAiWebsucheProvider implements KiProvider {
  readonly id: ProviderId = "openai";

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly url: string = OPENAI_RESPONSES_URL,
  ) {}

  async *chat(
    nachrichten: readonly ChatNachricht[],
    optionen: ChatOptionen,
  ): AsyncGenerator<ChatEreignis> {
    const key = await this.keyQuelle();
    if (!key) {
      throw new ChatFehler(
        "Für OpenAI ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).",
      );
    }
    // Privatsphäre-Regel aus Merkuly: Websuche nie mit Bild-Anhängen kombinieren
    if (nachrichten.some((n) => (n.bilder?.length ?? 0) > 0)) {
      throw new ChatFehler("Websuche und Bild-Anhänge lassen sich nicht kombinieren.");
    }

    const body = {
      model: optionen.modell,
      input: nachrichten.map((n) => ({
        role: n.rolle,
        content: [{ type: n.rolle === "assistant" ? "output_text" : "input_text", text: n.inhalt }],
      })),
      tools: [{ type: "web_search" }],
      max_output_tokens: optionen.maxTokens ?? 16000,
    };

    let antwort: Response;
    try {
      antwort = await this.fetchFn(this.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key.trim()}` },
        body: JSON.stringify(body),
        signal: optionen.signal,
      });
    } catch {
      if (optionen.signal?.aborted) throw abbruchFehler(optionen.signal);
      throw new ChatFehler("OpenAI ist nicht erreichbar – bitte Internetverbindung prüfen.");
    }
    if (!antwort.ok) {
      await antwort.body?.cancel().catch(() => {});
      throw new ChatFehler(fehlerMeldung(antwort.status, "OpenAI"), antwort.status);
    }

    let daten: ResponsesAntwort;
    try {
      daten = (await antwort.json()) as ResponsesAntwort;
    } catch {
      if (optionen.signal?.aborted) throw abbruchFehler(optionen.signal);
      throw new ChatFehler("OpenAI hat eine unlesbare Antwort geliefert.");
    }
    const { text, quellen } = extrahiereAntwort(daten);
    if (!text) throw new ChatFehler("OpenAI hat eine leere Antwort geliefert.");
    yield { art: "delta", text };
    yield {
      art: "fertig",
      verbrauch: daten.usage
        ? {
            eingabe: daten.usage.input_tokens ?? 0,
            ausgabe: daten.usage.output_tokens ?? 0,
            cacheTreffer: daten.usage.input_tokens_details?.cached_tokens ?? 0,
          }
        : null,
      quellen,
    };
  }
}
