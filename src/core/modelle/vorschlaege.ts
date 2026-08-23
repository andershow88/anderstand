// Vorschlagslisten je Anbieter (docs/05 §3): per Klick als verwaltete Modelle übernehmbar.
// Technische Namen decken sich mit der Preistabelle (core/pricing), wo Tarife bekannt sind.
import type { ModelEintrag } from "@/db/schema";
import type { ProviderId } from "@/core/provider/provider";

export type ModellVorschlag = Omit<ModelEintrag, "id" | "reihenfolge">;

export const MODELL_VORSCHLAEGE: Readonly<Partial<Record<ProviderId, readonly ModellVorschlag[]>>> =
  {
    openai: [
      {
        typ: "text",
        provider: "openai",
        technischerName: "gpt-5.5-2026-04-23",
        anzeigename: "GPT-5.5",
        aktiv: true,
        websuche: true,
        vision: true,
        maxEingabebilder: 4,
      },
      {
        typ: "bild",
        provider: "openai",
        technischerName: "gpt-image-1",
        anzeigename: "GPT Image",
        aktiv: true,
        websuche: false,
        vision: false,
        maxEingabebilder: 4,
      },
      {
        typ: "embedding",
        provider: "openai",
        technischerName: "text-embedding-3-small",
        anzeigename: "Embedding 3 small",
        aktiv: true,
        websuche: false,
        vision: false,
        maxEingabebilder: 0,
      },
    ],
    "azure-openai": [
      {
        typ: "text",
        provider: "azure-openai",
        technischerName: "gpt-5.4",
        anzeigename: "GPT-5.4 (Azure)",
        aktiv: true,
        websuche: false,
        vision: true,
        maxEingabebilder: 4,
      },
      {
        typ: "text",
        provider: "azure-openai",
        technischerName: "gpt-5.4-mini",
        anzeigename: "GPT-5.4 mini (Azure)",
        aktiv: true,
        websuche: false,
        vision: true,
        maxEingabebilder: 4,
      },
    ],
    gemini: [
      {
        typ: "text",
        provider: "gemini",
        technischerName: "gemini-2.5-pro",
        anzeigename: "Gemini 2.5 Pro",
        aktiv: true,
        websuche: false,
        vision: true,
        maxEingabebilder: 4,
      },
      {
        typ: "text",
        provider: "gemini",
        technischerName: "gemini-2.5-flash",
        anzeigename: "Gemini 2.5 Flash",
        aktiv: true,
        websuche: false,
        vision: true,
        maxEingabebilder: 4,
      },
      {
        typ: "bild",
        provider: "gemini",
        technischerName: "gemini-2.5-flash-image",
        anzeigename: "Gemini Image",
        aktiv: true,
        websuche: false,
        vision: false,
        maxEingabebilder: 3,
      },
    ],
    xai: [
      {
        typ: "text",
        provider: "xai",
        technischerName: "grok-4.6",
        anzeigename: "Grok 4.6",
        aktiv: true,
        websuche: false,
        vision: true,
        maxEingabebilder: 4,
      },
      {
        typ: "text",
        provider: "xai",
        technischerName: "grok-4.1-fast",
        anzeigename: "Grok 4.1 fast",
        aktiv: true,
        websuche: false,
        vision: false,
        maxEingabebilder: 0,
      },
      {
        typ: "bild",
        provider: "xai",
        technischerName: "grok-imagine-image-2.0",
        anzeigename: "Grok Imagine",
        aktiv: true,
        websuche: false,
        vision: false,
        maxEingabebilder: 1,
      },
    ],
  };

/** Anzeigefarbe je Provider (Badges; OpenAI/Gemini/Azure aus Merkuly, Rest neutral gewählt). */
export const PROVIDER_FARBEN: Readonly<Partial<Record<ProviderId, string>>> = {
  openai: "#0e8f70",
  gemini: "#1a5fc4",
  "azure-openai": "#005a9e",
  xai: "#6b7280",
};
