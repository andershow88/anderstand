// Aufbau der echten KI-Provider: plugin-http-fetch (umgeht CORS, respektiert den
// Capability-Scope) + kurzlebige Key-Quelle aus dem Schlüsselbund.
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { appDatenbank } from "./datenbank";
import { queryClient } from "./query-client";
import type { KiProvider } from "@/core/provider/chat";
import { GeminiProvider } from "@/core/provider/gemini";
import { OpenAiWebsucheProvider } from "@/core/provider/websuche";
import { OpenAiProvider } from "@/core/provider/openai";
import { mitProtokoll, type Feature } from "@/core/provider/protokoll";
import { RequestLogRepository } from "@/db/repositories/request-log";

let logRepo: RequestLogRepository | undefined;
const adapter = new Map<string, KiProvider>();

function keyQuelle(provider: string) {
  return () => invoke<string | null>("keychain_get", { provider });
}

/** Azure-Zugangsdaten aus den Einstellungen (Endpoint normalisiert, api-version mit Default). */
export async function azureKonfiguration(): Promise<{
  endpoint: string | null;
  apiVersion: string;
}> {
  const { appSettings } = await import("./datenbank");
  const roh =
    (await appSettings()
      .get("provider.azure-openai.endpoint")
      .catch(() => null)) ?? "";
  const apiVersion =
    (await appSettings()
      .get("provider.azure-openai.api-version")
      .catch(() => null)) || "2024-10-21";
  const endpoint = normalisiereEndpoint(roh);
  return { endpoint, apiVersion };
}

export function normalisiereEndpoint(roh: string): string | null {
  let wert = roh.trim();
  if (!wert) return null;
  if (!/^https?:\/\//i.test(wert)) wert = `https://${wert}`;
  return wert.endsWith("/") ? wert : `${wert}/`;
}

/** Protokoll-Senke: schreibt request_log UND hält Auswertung/System-Protokoll aktuell. */
class ProtokollSenke extends RequestLogRepository {
  override async eintragen(eintrag: Parameters<RequestLogRepository["eintragen"]>[0]) {
    await super.eintragen(eintrag);
    void queryClient.invalidateQueries({ queryKey: ["auswertung"] });
    void queryClient.invalidateQueries({ queryKey: ["system", "protokoll"] });
  }
}

export function requestLogRepository(): RequestLogRepository {
  logRepo ??= new ProtokollSenke(appDatenbank());
  return logRepo;
}

export function openaiProvider(): KiProvider {
  return chatProvider("openai");
}

/** Chat-Adapter je Anbieter (1.4): openai, xai, gemini, azure-openai. */
export function chatProvider(providerId: string): KiProvider {
  const vorhanden = adapter.get(providerId);
  if (vorhanden) return vorhanden;
  const f = (url: string, init: RequestInit) => tauriFetch(url, init);
  let neu: KiProvider;
  if (providerId === "openai") {
    neu = new OpenAiProvider(f, keyQuelle("openai"));
  } else if (providerId === "xai") {
    neu = new OpenAiProvider(f, keyQuelle("xai"), "https://api.x.ai/v1/chat/completions", {
      id: "xai",
      anbieterName: "xAI",
    });
  } else if (providerId === "gemini") {
    neu = new GeminiProvider(f, keyQuelle("gemini"));
  } else if (providerId === "azure-openai") {
    neu = new OpenAiProvider(f, keyQuelle("azure-openai"), undefined, {
      id: "azure-openai",
      anbieterName: "Azure OpenAI",
      headerFuerKey: (key) => ({ "api-key": key }),
      urlFuerModell: async (deployment) => {
        const { endpoint, apiVersion } = await azureKonfiguration();
        if (!endpoint) {
          throw new Error(
            "Für Azure OpenAI fehlt der Endpoint (Einstellungen → Anbieter & Keys → Azure OpenAI).",
          );
        }
        return `${endpoint}openai/deployments/${encodeURIComponent(deployment)}/chat/completions?api-version=${encodeURIComponent(apiVersion)}`;
      },
    });
  } else {
    throw new Error(`Kein Chat-Adapter für Anbieter „${providerId}".`);
  }
  adapter.set(providerId, neu);
  return neu;
}

/** Provider mit Anfrage-Protokoll (0.7): jede Anfrage erzeugt eine request_log-Zeile. */
export function openaiProviderMitProtokoll(feature: Feature): KiProvider {
  return chatProviderMitProtokoll("openai", feature);
}

/** Websuche (1.6): nur OpenAI, über die Responses-API. */
export function websucheProviderMitProtokoll(): KiProvider {
  const provider = new OpenAiWebsucheProvider(
    (url, init) => tauriFetch(url, init),
    keyQuelle("openai"),
  );
  return mitProtokoll(provider, "websuche", (eintrag) => requestLogRepository().eintragen(eintrag));
}

export function chatProviderMitProtokoll(providerId: string, feature: Feature): KiProvider {
  return mitProtokoll(chatProvider(providerId), feature, (eintrag) =>
    requestLogRepository().eintragen(eintrag),
  );
}
