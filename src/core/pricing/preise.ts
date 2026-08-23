// Preistabelle, wortgetreu aus Merkuly übernommen (Listenpreise; Quellen:
// OpenAiProvider.cs, AzureOpenAiProvider.cs, XaiProvider.cs, GoogleProvider.cs).
// USD je 1 Mio. Tokens; Zuordnung über den längsten passenden Präfix (xAI-Muster),
// damit Aliase wie "-latest" oder datierte Namen denselben Tarif bekommen.
// Cache-Rabatt gibt es wie in Merkuly nur dort, wo ein cacheInputUsd hinterlegt ist
// (sonst zählt Cache-Eingabe zum normalen Eingabepreis).
import type { TokenVerbrauch } from "@/core/provider/chat";
import type { ProviderId } from "@/core/provider/provider";

export interface TextPreis {
  provider: ProviderId;
  /** Modellname bzw. Präfix (längster Treffer gewinnt). */
  praefix: string;
  inputUsd: number;
  outputUsd: number;
  cacheInputUsd?: number;
}

export const TEXT_PREISE: readonly TextPreis[] = [
  // OpenAI (Listenpreise 2025)
  { provider: "openai", praefix: "gpt-5.5-2026-04-23", inputUsd: 1.25, outputUsd: 10.0 },
  // Azure OpenAI (Standard-Tier; Schlüssel = Deployment-Name)
  {
    provider: "azure-openai",
    praefix: "gpt-5.4-mini",
    inputUsd: 0.75,
    outputUsd: 4.5,
    cacheInputUsd: 0.08,
  },
  {
    provider: "azure-openai",
    praefix: "gpt-5.4",
    inputUsd: 2.5,
    outputUsd: 15.0,
    cacheInputUsd: 0.25,
  },
  // xAI (Basis-Tarif, Stand 08/2026)
  { provider: "xai", praefix: "grok-4.6", inputUsd: 2.0, outputUsd: 6.0 },
  { provider: "xai", praefix: "grok-4.5", inputUsd: 2.0, outputUsd: 6.0 },
  { provider: "xai", praefix: "grok-4.3", inputUsd: 1.25, outputUsd: 2.5 },
  { provider: "xai", praefix: "grok-4.20", inputUsd: 1.25, outputUsd: 2.5 },
  { provider: "xai", praefix: "grok-4.1-fast", inputUsd: 0.2, outputUsd: 0.5 },
  { provider: "xai", praefix: "grok-4-1-fast", inputUsd: 0.2, outputUsd: 0.5 },
  { provider: "xai", praefix: "grok-4-fast", inputUsd: 0.2, outputUsd: 0.5 },
  { provider: "xai", praefix: "grok-4", inputUsd: 3.0, outputUsd: 15.0 },
  { provider: "xai", praefix: "grok-3-mini", inputUsd: 0.3, outputUsd: 0.5 },
  { provider: "xai", praefix: "grok-3", inputUsd: 3.0, outputUsd: 15.0 },
  { provider: "xai", praefix: "grok-code-fast", inputUsd: 0.2, outputUsd: 1.5 },
  { provider: "xai", praefix: "grok-build", inputUsd: 1.0, outputUsd: 2.0 },
  // Google Gemini (Stand 2025)
  { provider: "gemini", praefix: "gemini-2.5-flash-lite", inputUsd: 0.1, outputUsd: 0.4 },
  { provider: "gemini", praefix: "gemini-2.5-flash", inputUsd: 0.3, outputUsd: 2.5 },
  { provider: "gemini", praefix: "gemini-2.5-pro", inputUsd: 1.25, outputUsd: 10.0 },
];

const MILLION = 1_000_000;

/** Rundung auf 6 Nachkommastellen (Azure-Muster; einzelne Aufrufe kosten weit unter 1 Cent). */
function runde6(wert: number): number {
  return Math.round(wert * 1e6) / 1e6;
}

/**
 * Berechnet den Preis eines Aufrufs in USD.
 * Unbekanntes Modell → null (keine Kennzahl statt falscher Zahl); 0 Tokens → 0.
 */
export function berechnePreisUsd(
  provider: ProviderId,
  modell: string,
  verbrauch: TokenVerbrauch,
): number | null {
  if (!modell.trim()) return null;
  const kandidaten = TEXT_PREISE.filter(
    (p) => p.provider === provider && modell.toLowerCase().startsWith(p.praefix.toLowerCase()),
  );
  if (kandidaten.length === 0) return null;
  const preis = kandidaten.reduce((a, b) => (b.praefix.length > a.praefix.length ? b : a));

  const eingabe = Math.max(0, verbrauch.eingabe);
  const ausgabe = Math.max(0, verbrauch.ausgabe);
  if (eingabe === 0 && ausgabe === 0) return 0;

  const cache = Math.min(Math.max(0, verbrauch.cacheTreffer), eingabe);
  const frisch = eingabe - cache;
  const cachePreis = preis.cacheInputUsd ?? preis.inputUsd;
  return runde6(
    (frisch / MILLION) * preis.inputUsd +
      (cache / MILLION) * cachePreis +
      (ausgabe / MILLION) * preis.outputUsd,
  );
}
