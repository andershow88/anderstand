// Google-Gemini-Adapter (1.4) nach Merkulys GoogleProvider: generateContent (nicht streamend,
// wie die Referenz), Antwort als ein Delta + fertig; Usage aus usageMetadata.
import {
  ChatFehler,
  type ChatEreignis,
  type ChatNachricht,
  type ChatOptionen,
  type KiProvider,
} from "./chat";
import { abbruchFehler, fehlerMeldung, type FetchFn, type KeyQuelle } from "./openai";
import type { ProviderId } from "./provider";

export const GEMINI_BASIS_URL = "https://generativelanguage.googleapis.com/v1beta/models";

interface GeminiAntwort {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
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
    } catch {
      if (optionen.signal?.aborted) throw abbruchFehler(optionen.signal);
      throw new ChatFehler("Google Gemini ist nicht erreichbar – bitte Internetverbindung prüfen.");
    }

    if (!antwort.ok) {
      // Nur echte Key-Fehler als solche melden – Gemini nutzt HTTP 400 auch für
      // Request-Fehler; der Grund steht im Fehlerbody (error.status/error.message).
      let meldung = "";
      let grund = "";
      try {
        const fehlerDaten = (await antwort.json()) as {
          error?: { message?: string; status?: string };
        };
        meldung = fehlerDaten.error?.message ?? "";
        grund = fehlerDaten.error?.status ?? "";
      } catch {
        await antwort.body?.cancel().catch(() => {});
      }
      const keyFehler =
        antwort.status === 401 ||
        antwort.status === 403 ||
        grund === "UNAUTHENTICATED" ||
        meldung.includes("API_KEY_INVALID") ||
        meldung.includes("API key");
      if (keyFehler) throw new ChatFehler(fehlerMeldung(401, "Google Gemini"), antwort.status);
      throw new ChatFehler(
        meldung
          ? `Google Gemini: HTTP ${antwort.status} – ${meldung.slice(0, 200)}`
          : fehlerMeldung(antwort.status, "Google Gemini"),
        antwort.status,
      );
    }

    let daten: GeminiAntwort;
    try {
      daten = (await antwort.json()) as GeminiAntwort;
    } catch {
      if (optionen.signal?.aborted) throw abbruchFehler(optionen.signal);
      throw new ChatFehler("Google Gemini hat eine unlesbare Antwort geliefert.");
    }
    const text = (daten.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    if (!text) {
      // Leere Antworten nicht als Erfolg durchreichen: Grund benennen (Safety, Token-Limit …)
      const grund = daten.promptFeedback?.blockReason ?? daten.candidates?.[0]?.finishReason;
      if (daten.promptFeedback?.blockReason || grund === "SAFETY") {
        throw new ChatFehler("Google Gemini hat die Antwort aus Sicherheitsgründen blockiert.");
      }
      if (grund === "MAX_TOKENS") {
        throw new ChatFehler(
          "Google Gemini hat das Token-Limit erreicht, bevor Text erzeugt wurde.",
        );
      }
      throw new ChatFehler(
        grund
          ? `Google Gemini hat eine leere Antwort geliefert (${grund}).`
          : "Google Gemini hat eine leere Antwort geliefert.",
      );
    }
    yield { art: "delta", text };
    const usage = daten.usageMetadata;
    yield {
      art: "fertig",
      verbrauch: usage
        ? {
            eingabe: usage.promptTokenCount ?? 0,
            // Thinking-Modelle rechnen Denk-Tokens als Ausgabe ab
            ausgabe: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0),
            cacheTreffer: 0,
          }
        : null,
    };
  }
}
