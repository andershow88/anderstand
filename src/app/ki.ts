// Aufbau der echten KI-Provider: plugin-http-fetch (umgeht CORS, respektiert den
// Capability-Scope) + kurzlebige Key-Quelle aus dem Schlüsselbund.
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { appDatenbank } from "./datenbank";
import type { KiProvider } from "@/core/provider/chat";
import { OpenAiProvider } from "@/core/provider/openai";
import { mitProtokoll, type Feature } from "@/core/provider/protokoll";
import { RequestLogRepository } from "@/db/repositories/request-log";

let openai: KiProvider | undefined;
let logRepo: RequestLogRepository | undefined;

export function requestLogRepository(): RequestLogRepository {
  logRepo ??= new RequestLogRepository(appDatenbank());
  return logRepo;
}

export function openaiProvider(): KiProvider {
  openai ??= new OpenAiProvider(
    (url, init) => tauriFetch(url, init),
    () => invoke<string | null>("keychain_get", { provider: "openai" }),
  );
  return openai;
}

/** Provider mit Anfrage-Protokoll (0.7): jede Anfrage erzeugt eine request_log-Zeile. */
export function openaiProviderMitProtokoll(feature: Feature): KiProvider {
  return mitProtokoll(openaiProvider(), feature, (eintrag) =>
    requestLogRepository().eintragen(eintrag),
  );
}
