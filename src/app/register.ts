// Handelsregister-Service (6.6): Client-Singleton + Hooks; jeder Abruf landet ohne
// Suchbegriffe/Firmen-Ids im request_log (Privatsphäre wie die Referenz).
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { useQuery } from "@tanstack/react-query";
import { requestLogRepository } from "./ki";
import { OpenRegisterClient } from "@/core/register/openregister";

let client: OpenRegisterClient | undefined;

export function openRegisterClient(): OpenRegisterClient {
  client ??= new OpenRegisterClient(
    (url, init) => tauriFetch(url, init),
    () => invoke<string | null>("keychain_get", { provider: "openregister" }),
  );
  return client;
}

/** Protokolliert Endpunkt + Credits, nie Suchbegriffe oder Firmen-Ids. */
export async function mitRegisterLog<T>(
  endpunkt: "suche" | "details" | "details-echtzeit" | "gesellschafter",
  arbeit: () => Promise<T>,
): Promise<T> {
  const start = Date.now();
  try {
    const ergebnis = await arbeit();
    await log(endpunkt, true, Date.now() - start);
    return ergebnis;
  } catch (fehler) {
    await log(endpunkt, false, Date.now() - start);
    throw fehler;
  }
}

async function log(endpunkt: string, erfolg: boolean, dauerMs: number) {
  await requestLogRepository()
    .eintragen({
      zeitpunkt: new Date(),
      feature: "register",
      provider: "openregister",
      modell: endpunkt,
      erfolg,
      tokensEingabe: null,
      tokensAusgabe: null,
      tokensCache: null,
      preisUsd: null,
      dauerMs,
    })
    .catch(() => {});
}

export function useRegisterCredits() {
  return useQuery({
    queryKey: ["register", "credits"],
    queryFn: () => openRegisterClient().credits(),
    staleTime: 30_000,
    retry: false,
  });
}
