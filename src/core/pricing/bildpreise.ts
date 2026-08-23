// Bildpreise, wortgetreu aus Merkuly (OpenAI Größe×Qualität-Matrix, xAI flat je Bild,
// Gemini pauschal). Unbekannt → null.
import type { ProviderId } from "@/core/provider/provider";

const OPENAI_MATRIX: Record<string, number> = {
  "1024x1024|low": 0.011,
  "1024x1024|medium": 0.042,
  "1024x1024|high": 0.167,
  "1024x1536|low": 0.016,
  "1024x1536|medium": 0.063,
  "1024x1536|high": 0.25,
  "1536x1024|low": 0.016,
  "1536x1024|medium": 0.063,
  "1536x1024|high": 0.25,
};

const XAI_FLAT: [string, number][] = [
  ["grok-imagine-image-2.0", 0.04],
  ["grok-imagine-image-pro", 0.05],
  ["grok-imagine-image-quality", 0.05],
  ["grok-imagine-image", 0.02],
  ["grok-2-image", 0.07],
];

export function bildPreisUsd(
  provider: ProviderId,
  modell: string,
  groesse: string,
  qualitaet: string,
  eingabeBilder = 0,
): number | null {
  if (provider === "openai") {
    if (!/gpt-image/i.test(modell)) return null;
    const s = groesse === "auto" ? "1024x1024" : groesse;
    const q = qualitaet === "auto" ? "medium" : qualitaet;
    return OPENAI_MATRIX[`${s}|${q}`] ?? null;
  }
  if (provider === "xai") {
    const treffer = XAI_FLAT.filter(([p]) => modell.toLowerCase().startsWith(p)).sort(
      (a, b) => b[0].length - a[0].length,
    )[0];
    if (!treffer) return null;
    // xAI berechnet bei Edits Eingabe- UND Ausgabebild
    return treffer[1] * (1 + Math.max(0, eingabeBilder));
  }
  if (provider === "gemini") {
    return /image/i.test(modell) ? 0.039 : null;
  }
  return null;
}
