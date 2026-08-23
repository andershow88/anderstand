// Entwicklungs-Werkzeug (Akzeptanz 0.6): chat() streamt Tokens in die Konsole.
// Wird ausschließlich im Dev-Build geladen (dynamischer Import hinter import.meta.env.DEV)
// und ist damit in Produktion nicht erreichbar (CLAUDE.md).
import { openaiProviderMitProtokoll, requestLogRepository } from "./ki";
import { OpenAiProvider } from "@/core/provider/openai";
import type { KiProvider } from "@/core/provider/chat";
import { mitProtokoll } from "@/core/provider/protokoll";

declare global {
  interface Window {
    buetti?: { chatTest: (prompt: string, modell?: string, mockUrl?: string) => Promise<void> };
  }
}

export function installDevChatTest(): void {
  window.buetti = {
    async chatTest(prompt: string, modell = "gpt-4.1-mini", mockUrl?: string) {
      // mockUrl: lokaler SSE-Mock für Tests ohne Key (Browser-fetch statt plugin-http).
      // Beide Pfade laufen protokolliert – Akzeptanz 0.7: jede Anfrage erzeugt eine Log-Zeile.
      const provider: KiProvider = mockUrl
        ? mitProtokoll(
            new OpenAiProvider(
              (url, init) => window.fetch(url, init),
              async () => "sk-mock",
              mockUrl,
            ),
            "chat",
            (eintrag) => requestLogRepository().eintragen(eintrag),
          )
        : openaiProviderMitProtokoll("chat");
      console.info(`[Bütti] chat() an ${modell}: "${prompt}"`);
      const start = performance.now();
      let anzahl = 0;
      try {
        for await (const ereignis of provider.chat([{ rolle: "user", inhalt: prompt }], {
          modell,
        })) {
          if (ereignis.art === "delta") {
            anzahl += 1;
            console.log(ereignis.text);
          } else {
            console.info(
              `[Bütti] fertig: ${anzahl} Stücke in ${Math.round(performance.now() - start)} ms`,
              ereignis.verbrauch,
            );
          }
        }
      } catch (fehler) {
        console.error("[Bütti] Chat fehlgeschlagen:", fehler);
      }
    },
  };
  console.info('[Bütti] Dev-Chat bereit: await window.buetti.chatTest("Sag hallo")');
}
