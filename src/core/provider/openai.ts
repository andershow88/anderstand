// OpenAI-Adapter: schlanker REST-Client (Chat Completions, SSE-Streaming) mit injizierbarem
// fetch (App: @tauri-apps/plugin-http; Tests: Fake). Der Key kommt kurzlebig aus einer
// Key-Quelle (App: keychain_get) und wird nie gehalten oder geloggt.
import {
  ChatFehler,
  type ChatEreignis,
  type ChatNachricht,
  type ChatOptionen,
  type KiProvider,
  type TokenVerbrauch,
} from "./chat";
import type { ProviderId } from "./provider";
import { SseParser } from "./sse";

export const OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions";

export type FetchFn = (url: string, init: RequestInit) => Promise<Response>;
export type KeyQuelle = () => Promise<string | null>;

/** Abweichungen OpenAI-kompatibler Anbieter (xAI: nur URL; Azure: api-key-Header + Deployment-URL). */
export interface KompatibelOptionen {
  id?: ProviderId;
  anbieterName?: string;
  /** Auth-Header aus dem Key (Standard: Authorization Bearer). */
  headerFuerKey?: (key: string) => Record<string, string>;
  /** Dynamische URL je Modell (Azure: Deployment im Pfad); hat Vorrang vor `url`. */
  urlFuerModell?: (modell: string) => Promise<string>;
}

interface StreamChunk {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    prompt_tokens_details?: { cached_tokens?: number };
  } | null;
  error?: { message?: string };
}

function verbrauchAus(usage: NonNullable<StreamChunk["usage"]>): TokenVerbrauch {
  return {
    eingabe: usage.prompt_tokens ?? 0,
    ausgabe: usage.completion_tokens ?? 0,
    cacheTreffer: usage.prompt_tokens_details?.cached_tokens ?? 0,
  };
}

/** Deutsche Meldung für einen HTTP-Fehlerstatus – ohne Body-Text (kann Key-Fragmente enthalten). */
/** Kanonischer Abbruch (Vertrag in chat.ts): Signal-Abbrüche immer als AbortError werfen,
 *  denn plugin-http liefert beim Abbruch rohe Strings statt DOMExceptions. */
export function abbruchFehler(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("Abgebrochen", "AbortError");
}

export function fehlerMeldung(status: number, anbieter = "OpenAI"): string {
  if (status === 401 || status === 403) return `Der ${anbieter}-Key ist ungültig oder gesperrt.`;
  if (status === 404) return "Das gewählte Modell ist unter diesem Key nicht verfügbar.";
  if (status === 429) return "Rate-Limit erreicht – bitte kurz warten und erneut versuchen.";
  if (status >= 500)
    return `${anbieter} meldet einen Serverfehler – bitte später erneut versuchen.`;
  return `Unerwartete Antwort von ${anbieter} (HTTP ${status}).`;
}

export class OpenAiProvider implements KiProvider {
  readonly id: ProviderId;
  private readonly anbieterName: string;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    /** Abweichende Basis-URL (xAI, Tests/Mocks); Standard ist die OpenAI-URL. */
    private readonly url: string = OPENAI_CHAT_URL,
    private readonly optionen: KompatibelOptionen = {},
  ) {
    this.id = optionen.id ?? "openai";
    this.anbieterName = optionen.anbieterName ?? "OpenAI";
  }

  async *chat(
    nachrichten: readonly ChatNachricht[],
    optionen: ChatOptionen,
  ): AsyncGenerator<ChatEreignis> {
    const key = await this.keyQuelle();
    if (!key) {
      throw new ChatFehler(
        `Für ${this.anbieterName} ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).`,
      );
    }
    const zielUrl = this.optionen.urlFuerModell
      ? await this.optionen.urlFuerModell(optionen.modell)
      : this.url;
    const authHeader = this.optionen.headerFuerKey?.(key.trim()) ?? {
      Authorization: `Bearer ${key.trim()}`,
    };

    const body: Record<string, unknown> = {
      model: optionen.modell,
      messages: nachrichten.map((n) =>
        n.bilder && n.bilder.length > 0
          ? {
              role: n.rolle,
              content: [
                { type: "text", text: n.inhalt },
                ...n.bilder.map((b) => ({
                  type: "image_url",
                  image_url: { url: `data:${b.mime};base64,${b.base64}` },
                })),
              ],
            }
          : { role: n.rolle, content: n.inhalt },
      ),
      stream: true,
      stream_options: { include_usage: true },
    };
    // Achtung: Reasoning-Modelle (gpt-5/o-Familie) akzeptieren nur die Default-temperature –
    // der Wert wird deshalb nur gesendet, wenn er ausdrücklich gesetzt ist.
    if (optionen.temperature !== undefined) body.temperature = optionen.temperature;
    // Default 16000 wie in Merkuly: Reasoning-Tokens zehren vom Budget; ein zu kleines
    // Limit liefert leere Antworten mit finish_reason=length statt eines Fehlers.
    body.max_completion_tokens = optionen.maxTokens ?? 16000;

    let antwort: Response;
    try {
      antwort = await this.fetchFn(zielUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeader,
        },
        body: JSON.stringify(body),
        signal: optionen.signal,
      });
    } catch {
      if (optionen.signal?.aborted) throw abbruchFehler(optionen.signal);
      throw new ChatFehler(
        `${this.anbieterName} ist nicht erreichbar – bitte Internetverbindung prüfen.`,
      );
    }

    if (!antwort.ok) {
      // Body freigeben, sonst hält die Rust-Seite Response + Verbindung bis zum Webview-Ende
      await antwort.body?.cancel().catch(() => {});
      throw new ChatFehler(fehlerMeldung(antwort.status, this.anbieterName), antwort.status);
    }
    if (!antwort.body) {
      throw new ChatFehler(`${this.anbieterName} hat keinen Antwortstrom geliefert.`);
    }

    const parser = new SseParser();
    const reader = antwort.body.getReader();
    let verbrauch: TokenVerbrauch | null = null;
    let fertigGemeldet = false;
    let eventsGesehen = false;

    try {
      for (;;) {
        let done: boolean;
        let value: Uint8Array | undefined;
        try {
          ({ done, value } = await reader.read());
        } catch (fehler) {
          // Kanonischer Abbruch (Vertrag in chat.ts): Signal-Abbrüche als AbortError,
          // alles andere (Plugin liefert teils nackte Strings) als ChatFehler.
          if (optionen.signal?.aborted) throw abbruchFehler(optionen.signal);
          void fehler;
          throw new ChatFehler(
            "Die Verbindung zu OpenAI wurde unterbrochen – Antwort unvollständig.",
          );
        }
        const events = done ? parser.flush() : parser.chunk(value ?? new Uint8Array());
        for (const event of events) {
          eventsGesehen = true;
          if (event.event === "error") {
            throw new ChatFehler("Der Anbieter hat den Strom mit einem Fehler beendet.");
          }
          if (event.data === "[DONE]") continue;
          let chunk: StreamChunk;
          try {
            chunk = JSON.parse(event.data) as StreamChunk;
          } catch {
            continue; // defekte Zwischenzeile überspringen
          }
          if (chunk.error?.message) {
            throw new ChatFehler("Der Anbieter hat den Strom mit einem Fehler beendet.");
          }
          const text = chunk.choices?.[0]?.delta?.content;
          if (text) yield { art: "delta", text };
          if (chunk.usage) verbrauch = verbrauchAus(chunk.usage);
        }
        if (done) break;
      }
      if (!eventsGesehen) {
        // HTTP 200 ohne ein einziges SSE-Event: kein Stream (z. B. JSON-Fehlerbody)
        throw new ChatFehler(
          `${this.anbieterName} hat keinen Antwortstrom geliefert (unerwartetes Format).`,
        );
      }
      fertigGemeldet = true;
      yield { art: "fertig", verbrauch };
    } finally {
      if (!fertigGemeldet) {
        // Abbruch/Fehler: Verbindung schließen, damit der Rust-Request endet
        await reader.cancel().catch(() => {});
      }
    }
  }
}
