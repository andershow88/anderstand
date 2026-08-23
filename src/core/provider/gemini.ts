// Google-Gemini-Adapter (1.4) nach Merkulys GoogleProvider: generateContent (nicht streamend,
// wie die Referenz), Antwort als ein Delta + fertig; Usage aus usageMetadata.
import {
  ChatFehler,
  type ChatEreignis,
  type ChatNachricht,
  type ChatOptionen,
  type KiProvider,
} from "./chat";
import { fehlerMeldung, type FetchFn, type KeyQuelle } from "./openai";
import type { ProviderId } from "./provider";

export const GEMINI_BASIS_URL = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiAntwort {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
}

export class GeminiProvider implements KiProvider {
  readonly id: ProviderId = "gemini";

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl: string = GEMINI_BASIS_URL,
  ) {}

  async *chat(
    nachrichten: readonly ChatNachricht[],
    optionen: ChatOptionen,
  ): AsyncGenerator<ChatEreignis> {
    const key = await this.keyQuelle();
    if (!key) {
      throw new ChatFehler(
        "Für Google Gemini ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).",
      );
    }

    const system = nachrichten.filter((n) => n.rolle === "system");
    const verlauf = nachrichten.filter((n) => n.rolle !== "system");
    const body: Record<string, unknown> = {
      contents: verlauf.map((n) => ({
        role: n.rolle === "assistant" ? "model" : "user",
        parts: [
          { text: n.inhalt },
          ...(n.bilder ?? []).map((b) => ({ inline_data: { mime_type: b.mime, data: b.base64 } })),
        ],
      })),
      generationConfig: { maxOutputTokens: optionen.maxTokens ?? 8192 },
    };
    if (system.length > 0) {
      body.systemInstruction = { parts: system.map((n) => ({ text: n.inhalt })) };
    }

    let antwort: Response;
    try {
      antwort = await this.fetchFn(
        `${this.basisUrl}/${encodeURIComponent(optionen.modell)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key.trim() },
          body: JSON.stringify(body),
          signal: optionen.signal,
        },
      );
    } catch (fehler) {
      if (optionen.signal?.aborted) throw fehler;
      throw new ChatFehler("Google Gemini ist nicht erreichbar – bitte Internetverbindung prüfen.");
    }

    if (!antwort.ok) {
      await antwort.body?.cancel().catch(() => {});
      // Gemini meldet ungültige Keys oft als HTTP 400
      const status = antwort.status === 400 ? 401 : antwort.status;
      throw new ChatFehler(fehlerMeldung(status, "Google Gemini"), antwort.status);
    }

    let daten: GeminiAntwort;
    try {
      daten = (await antwort.json()) as GeminiAntwort;
    } catch {
      throw new ChatFehler("Google Gemini hat eine unlesbare Antwort geliefert.");
    }
    const text = (daten.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    if (text) yield { art: "delta", text };
    const usage = daten.usageMetadata;
    yield {
      art: "fertig",
      verbrauch: usage
        ? {
            eingabe: usage.promptTokenCount ?? 0,
            ausgabe: usage.candidatesTokenCount ?? 0,
            cacheTreffer: 0,
          }
        : null,
    };
  }
}
