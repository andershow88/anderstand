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
export function fehlerMeldung(status: number): string {
  if (status === 401 || status === 403) return "Der OpenAI-Key ist ungültig oder gesperrt.";
  if (status === 404) return "Das gewählte Modell ist unter diesem Key nicht verfügbar.";
  if (status === 429) return "Rate-Limit erreicht – bitte kurz warten und erneut versuchen.";
  if (status >= 500) return "OpenAI meldet einen Serverfehler – bitte später erneut versuchen.";
  return `Unerwartete Antwort von OpenAI (HTTP ${status}).`;
}

export class OpenAiProvider implements KiProvider {
  readonly id: ProviderId = "openai";

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    /** Abweichende Basis-URL nur für Tests/Mocks; Produktion nutzt immer die OpenAI-URL. */
    private readonly url: string = OPENAI_CHAT_URL,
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

    const body: Record<string, unknown> = {
      model: optionen.modell,
      messages: nachrichten.map((n) => ({ role: n.rolle, content: n.inhalt })),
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
      antwort = await this.fetchFn(this.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key.trim()}`,
        },
        body: JSON.stringify(body),
        signal: optionen.signal,
      });
    } catch (fehler) {
      if (optionen.signal?.aborted) throw fehler;
      throw new ChatFehler("OpenAI ist nicht erreichbar – bitte Internetverbindung prüfen.");
    }

    if (!antwort.ok) {
      // Body freigeben, sonst hält die Rust-Seite Response + Verbindung bis zum Webview-Ende
      await antwort.body?.cancel().catch(() => {});
      throw new ChatFehler(fehlerMeldung(antwort.status), antwort.status);
    }
    if (!antwort.body) {
      throw new ChatFehler("OpenAI hat keinen Antwortstrom geliefert.");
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
          if (optionen.signal?.aborted) {
            throw optionen.signal.reason instanceof Error
              ? optionen.signal.reason
              : new DOMException("Abgebrochen", "AbortError");
          }
          void fehler;
          throw new ChatFehler(
            "Die Verbindung zu OpenAI wurde unterbrochen – Antwort unvollständig.",
          );
        }
        const events = done ? parser.flush() : parser.chunk(value ?? new Uint8Array());
        for (const event of events) {
          eventsGesehen = true;
          if (event.event === "error") {
            throw new ChatFehler("OpenAI hat den Strom mit einem Fehler beendet.");
          }
          if (event.data === "[DONE]") continue;
          let chunk: StreamChunk;
          try {
            chunk = JSON.parse(event.data) as StreamChunk;
          } catch {
            continue; // defekte Zwischenzeile überspringen
          }
          if (chunk.error?.message) {
            throw new ChatFehler("OpenAI hat den Strom mit einem Fehler beendet.");
          }
          const text = chunk.choices?.[0]?.delta?.content;
          if (text) yield { art: "delta", text };
          if (chunk.usage) verbrauch = verbrauchAus(chunk.usage);
        }
        if (done) break;
      }
      if (!eventsGesehen) {
        // HTTP 200 ohne ein einziges SSE-Event: kein Stream (z. B. JSON-Fehlerbody)
        throw new ChatFehler("OpenAI hat keinen Antwortstrom geliefert (unerwartetes Format).");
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
