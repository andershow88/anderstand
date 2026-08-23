// Anbieter-Register (UI-frei). Ids sind stabil und identisch mit der Rust-Seite
// (src-tauri/src/schluesselbund.rs) sowie später mit request_log/providers (docs/02 §4).

export type ProviderId =
  | "openai"
  | "azure-openai"
  | "gemini"
  | "xai"
  | "elevenlabs"
  | "fishaudio"
  | "azure-speech"
  | "openregister";

export interface Provider {
  id: ProviderId;
  name: string;
  /** Wofür der Anbieter in Anderstand zuständig ist (docs/05 §2). */
  zweck: string;
  /** Platzhalter für das Key-Feld. */
  keyPlatzhalter: string;
  /** Verbindungstest verfügbar? (Chat-Anbieter seit 1.4; Voice/Register folgen mit 6.x.) */
  testbar: boolean;
}

export const PROVIDER: readonly Provider[] = [
  {
    id: "openai",
    name: "OpenAI",
    zweck: "Chat (GPT), Websuche, Bilder, Embeddings",
    keyPlatzhalter: "sk-…",
    testbar: true,
  },
  {
    id: "azure-openai",
    name: "Azure OpenAI",
    zweck: "Chat, Bilder und Embeddings über die eigene Azure-Ressource",
    keyPlatzhalter: "Azure-Key",
    testbar: true,
  },
  {
    id: "gemini",
    name: "Google Gemini",
    zweck: "Chat, Bild-Modelle, Embeddings",
    keyPlatzhalter: "AIza…",
    testbar: true,
  },
  {
    id: "xai",
    name: "xAI Grok",
    zweck: "Chat (Grok) und Bilder (grok-imagine-image-2.0)",
    keyPlatzhalter: "xai-…",
    testbar: true,
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    zweck: "Stimmen klonen, Vorlesen mit Klonstimme",
    keyPlatzhalter: "ElevenLabs-Key",
    testbar: false,
  },
  {
    id: "fishaudio",
    name: "fish.audio",
    zweck: "Stimmen klonen, Vorlesen",
    keyPlatzhalter: "fish.audio-Key",
    testbar: false,
  },
  {
    id: "azure-speech",
    name: "Azure Speech",
    zweck: "Vorlesen (Standardstimmen) und Diktat",
    keyPlatzhalter: "Azure-Speech-Key",
    testbar: false,
  },
  {
    id: "openregister",
    name: "openregister",
    zweck: "Handelsregister-Abfragen (optional)",
    keyPlatzhalter: "openregister-Key",
    testbar: false,
  },
];

export function providerNachId(id: ProviderId): Provider {
  const provider = PROVIDER.find((p) => p.id === id);
  if (!provider) throw new Error(`Unbekannter Anbieter: ${id}`);
  return provider;
}
