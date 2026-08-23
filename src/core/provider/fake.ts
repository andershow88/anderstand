// Fake-Provider für Tests und Entwicklung ohne API-Aufrufe (docs/04 Teststrategie).
import type { ChatEreignis, ChatNachricht, ChatOptionen, KiProvider, TokenVerbrauch } from "./chat";
import type { ProviderId } from "./provider";

export interface FakeSkript {
  /** Text, der in Stücken gestreamt wird. */
  antwort: string;
  /** Stückgröße in Zeichen (Standard 5). */
  stueckGroesse?: number;
  verbrauch?: TokenVerbrauch | null;
}

/** Streamt eine vorgegebene Antwort und zeichnet die Aufrufe auf. */
export class FakeProvider implements KiProvider {
  readonly id: ProviderId = "openai";
  readonly aufrufe: { nachrichten: readonly ChatNachricht[]; optionen: ChatOptionen }[] = [];

  constructor(private readonly skript: FakeSkript) {}

  async *chat(
    nachrichten: readonly ChatNachricht[],
    optionen: ChatOptionen,
  ): AsyncGenerator<ChatEreignis> {
    this.aufrufe.push({ nachrichten, optionen });
    const groesse = this.skript.stueckGroesse ?? 5;
    for (let i = 0; i < this.skript.antwort.length; i += groesse) {
      optionen.signal?.throwIfAborted();
      yield { art: "delta", text: this.skript.antwort.slice(i, i + groesse) };
    }
    yield { art: "fertig", verbrauch: this.skript.verbrauch ?? null };
  }
}
