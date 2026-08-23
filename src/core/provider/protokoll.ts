// Protokollierender Wrapper um einen KiProvider (Akzeptanz 0.7: jede Anfrage erzeugt
// eine Log-Zeile mit Tokens/Preis). Die Senke ist injizierbar (App: request_log-Repository,
// Tests: Fake); ein Fehler der Senke bricht den Chat nie ab (Merkuly-Muster).
import type { ChatEreignis, ChatNachricht, ChatOptionen, KiProvider } from "./chat";
import { berechnePreisUsd } from "@/core/pricing/preise";

/** Funktionsbereiche wie in Merkulys AiRequestType, als stabile Strings. */
export type Feature =
  | "chat"
  | "witz"
  | "dokument"
  | "url"
  | "bild"
  | "websuche"
  | "wissensbasis"
  | "mail"
  | "voice"
  | "register";

export interface ProtokollEintrag {
  zeitpunkt: Date;
  feature: Feature;
  provider: string;
  modell: string;
  erfolg: boolean;
  tokensEingabe: number | null;
  tokensAusgabe: number | null;
  tokensCache: number | null;
  preisUsd: number | null;
  dauerMs: number;
}

export type ProtokollSenke = (eintrag: ProtokollEintrag) => Promise<void>;

export interface ProtokollUhr {
  jetzt(): Date;
  /** Monotone Millisekunden für die Dauermessung. */
  messe(): number;
}

const STANDARD_UHR: ProtokollUhr = {
  jetzt: () => new Date(),
  messe: () => performance.now(),
};

/** Umhüllt einen Provider, sodass jeder chat()-Aufruf genau eine Log-Zeile erzeugt. */
export function mitProtokoll(
  provider: KiProvider,
  feature: Feature,
  senke: ProtokollSenke,
  uhr: ProtokollUhr = STANDARD_UHR,
): KiProvider {
  return {
    id: provider.id,
    async *chat(
      nachrichten: readonly ChatNachricht[],
      optionen: ChatOptionen,
    ): AsyncGenerator<ChatEreignis> {
      const zeitpunkt = uhr.jetzt();
      const start = uhr.messe();
      let eintrag: ProtokollEintrag | null = null;

      const schreibe = async (e: ProtokollEintrag) => {
        try {
          await senke(e);
        } catch (fehler) {
          // Protokollfehler dürfen den Chat nicht brechen (Merkuly-Muster)
          console.warn("Anfrage-Protokoll konnte nicht geschrieben werden:", fehler);
        }
      };

      let geschrieben = false;
      try {
        for await (const ereignis of provider.chat(nachrichten, optionen)) {
          if (ereignis.art === "fertig") {
            const verbrauch = ereignis.verbrauch;
            eintrag = {
              zeitpunkt,
              feature,
              provider: provider.id,
              modell: optionen.modell,
              erfolg: true,
              tokensEingabe: verbrauch?.eingabe ?? null,
              tokensAusgabe: verbrauch?.ausgabe ?? null,
              tokensCache: verbrauch?.cacheTreffer ?? null,
              preisUsd: verbrauch
                ? berechnePreisUsd(provider.id, optionen.modell, verbrauch)
                : null,
              dauerMs: Math.round(uhr.messe() - start),
            };
          }
          yield ereignis;
        }
      } catch (fehler) {
        geschrieben = true;
        await schreibe({
          zeitpunkt,
          feature,
          provider: provider.id,
          modell: optionen.modell,
          erfolg: false,
          tokensEingabe: null,
          tokensAusgabe: null,
          tokensCache: null,
          preisUsd: null,
          dauerMs: Math.round(uhr.messe() - start),
        });
        throw fehler;
      } finally {
        // finally läuft auch, wenn der Konsument per break/return() aussteigt –
        // erst damit gilt „jede Anfrage erzeugt genau eine Log-Zeile".
        if (!geschrieben) {
          await schreibe(
            eintrag ?? {
              zeitpunkt,
              feature,
              provider: provider.id,
              modell: optionen.modell,
              erfolg: true,
              tokensEingabe: null,
              tokensAusgabe: null,
              tokensCache: null,
              preisUsd: null,
              dauerMs: Math.round(uhr.messe() - start),
            },
          );
        }
      }
    },
  };
}
