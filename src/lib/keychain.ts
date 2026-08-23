// Brücke zu den Keychain-/Test-Commands der nativen Schicht.
// Der Key wird nur zum Speichern übergeben und nie zurückgelesen oder gehalten.
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { ProviderId } from "@/core/provider/provider";

export interface TestErgebnis {
  ok: boolean;
  status: number | null;
  dauer_ms: number;
  meldung: string;
}

export async function keySpeichern(provider: ProviderId, key: string): Promise<void> {
  if (!isTauri()) throw new Error("Der Schlüsselbund ist nur in der App verfügbar.");
  await invoke("keychain_set", { provider, key });
}

export async function keyVorhanden(provider: ProviderId): Promise<boolean> {
  if (!isTauri()) return false;
  return invoke<boolean>("keychain_vorhanden", { provider });
}

export async function keyLoeschen(provider: ProviderId): Promise<void> {
  if (!isTauri()) throw new Error("Der Schlüsselbund ist nur in der App verfügbar.");
  await invoke("keychain_delete", { provider });
}

export async function verbindungTesten(
  provider: ProviderId,
  azure?: { endpoint: string | null; apiVersion: string },
): Promise<TestErgebnis> {
  if (!isTauri()) throw new Error("Der Verbindungstest ist nur in der App verfügbar.");
  return invoke<TestErgebnis>("provider_testen", {
    provider,
    endpoint: azure?.endpoint ?? null,
    apiVersion: azure?.apiVersion ?? null,
  });
}
