// App-Service Bildstudio (3.1/3.2): Adapter, Galerie, Protokoll (request_log feature "bild").
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { appDatenbank } from "./datenbank";
import { requestLogRepository } from "./ki";
import { GeminiBildProvider, OpenAiBildProvider, XaiBildProvider } from "@/core/bilder/adapter";
import type { BildAnfrage, BildProvider } from "@/core/bilder/typen";
import { bildPreisUsd } from "@/core/pricing/bildpreise";
import { anhangLoeschen, anhangSpeichern } from "@/lib/anhaenge";
import { BilderRepository } from "@/db/repositories/bilder";
import type { ProviderId } from "@/core/provider/provider";

let repo: BilderRepository | undefined;

export function bilderRepository(): BilderRepository {
  repo ??= new BilderRepository(appDatenbank());
  return repo;
}

const adapter = new Map<string, BildProvider>();

export function bildProvider(providerId: string): BildProvider {
  const vorhanden = adapter.get(providerId);
  if (vorhanden) return vorhanden;
  const f = (url: string, init: RequestInit) => tauriFetch(url, init);
  const key = (p: string) => () => invoke<string | null>("keychain_get", { provider: p });
  let neu: BildProvider;
  if (providerId === "openai") neu = new OpenAiBildProvider(f, key("openai"));
  else if (providerId === "xai") neu = new XaiBildProvider(f, key("xai"));
  else if (providerId === "gemini") neu = new GeminiBildProvider(f, key("gemini"));
  else throw new Error(`Kein Bild-Adapter für Anbieter „${providerId}".`);
  adapter.set(providerId, neu);
  return neu;
}

export const GALERIE_KEY = ["galerie"] as const;

export function useGalerie() {
  return useQuery({
    queryKey: GALERIE_KEY,
    queryFn: () => bilderRepository().galerie(),
    enabled: isTauri(),
  });
}

export interface BildAuftrag extends BildAnfrage {
  providerId: ProviderId;
  art: "generiert" | "bearbeitet";
}

/** Erzeugt/bearbeitet ein Bild, legt es unter files/ ab und protokolliert die Anfrage. */
export async function bildAusfuehren(auftrag: BildAuftrag): Promise<number> {
  const provider = bildProvider(auftrag.providerId);
  const start = performance.now();
  const zeitpunkt = new Date();
  let erfolg = false;
  try {
    const ergebnis =
      auftrag.art === "bearbeitet"
        ? await provider.bearbeiten(auftrag)
        : await provider.erzeugen(auftrag);
    erfolg = true;
    const pfad = await anhangSpeichern({
      dateiname: `bild-${auftrag.modell}.png`,
      mime: ergebnis.mime,
      base64: ergebnis.base64,
      groesseBytes: Math.floor((ergebnis.base64.length * 3) / 4),
    });
    return await bilderRepository().eintragen({
      prompt: auftrag.prompt,
      provider: auftrag.providerId,
      modell: auftrag.modell,
      pfad,
      art: auftrag.art,
    });
  } finally {
    const preis = erfolg
      ? bildPreisUsd(
          auftrag.providerId,
          auftrag.modell,
          auftrag.groesse,
          auftrag.qualitaet,
          auftrag.art === "bearbeitet" ? (auftrag.bilder?.length ?? 0) : 0,
        )
      : null;
    await requestLogRepository()
      .eintragen({
        zeitpunkt,
        feature: "bild",
        provider: auftrag.providerId,
        modell: auftrag.modell,
        erfolg,
        tokensEingabe: null,
        tokensAusgabe: null,
        tokensCache: null,
        preisUsd: preis,
        dauerMs: Math.round(performance.now() - start),
      })
      .catch((fehler) => console.warn("Bild-Protokoll fehlgeschlagen:", fehler));
  }
}

export function useBildAusfuehren() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: bildAusfuehren,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: GALERIE_KEY }),
  });
}

export function useBildLoeschen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      // Bilddatei unter files/ mitlöschen – die DB hält nur Metadaten
      const bild = (await bilderRepository().galerie()).find((b) => b.id === id);
      if (bild) await anhangLoeschen(bild.pfad).catch(() => {});
      await bilderRepository().loeschen(id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: GALERIE_KEY }),
  });
}
