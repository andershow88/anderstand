// Auswertung-Service (7.1): Aggregations-Hooks über request_log + Budget-Setting.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appDatenbank, appSettings } from "./datenbank";
import { AuswertungRepository } from "@/db/repositories/request-log";

let repo: AuswertungRepository | undefined;

export function auswertungRepository(): AuswertungRepository {
  repo ??= new AuswertungRepository(appDatenbank());
  return repo;
}

export type Zeitraum = "7" | "30" | "90" | "alle";

export function zeitraumVonMs(zeitraum: Zeitraum): number {
  if (zeitraum === "alle") return 0;
  return Date.now() - Number(zeitraum) * 24 * 60 * 60 * 1000;
}

// Rollendes Zeitfenster: beim Öffnen immer frisch rechnen (Date.now() in der queryFn)
const FRISCH = { staleTime: 0 } as const;

export function useKpis(zeitraum: Zeitraum) {
  return useQuery({
    queryKey: ["auswertung", "kpis", zeitraum],
    queryFn: () => auswertungRepository().kpis(zeitraumVonMs(zeitraum)),
    ...FRISCH,
  });
}

export function useProTag(tage: number) {
  return useQuery({
    queryKey: ["auswertung", "tage", tage],
    queryFn: () => auswertungRepository().proTag(tage),
    ...FRISCH,
  });
}

export function useProModell(zeitraum: Zeitraum) {
  return useQuery({
    queryKey: ["auswertung", "modelle", zeitraum],
    queryFn: () => auswertungRepository().proModell(zeitraumVonMs(zeitraum)),
    ...FRISCH,
  });
}

export function useProFeature(zeitraum: Zeitraum) {
  return useQuery({
    queryKey: ["auswertung", "features", zeitraum],
    queryFn: () => auswertungRepository().proFeature(zeitraumVonMs(zeitraum)),
    ...FRISCH,
  });
}

export function useDrilldown(feature: string | null, zeitraum: Zeitraum) {
  return useQuery({
    queryKey: ["auswertung", "drilldown", feature, zeitraum],
    queryFn: () =>
      feature ? auswertungRepository().modelleFuerFeature(feature, zeitraumVonMs(zeitraum)) : [],
    enabled: feature !== null,
    ...FRISCH,
  });
}

export const BUDGET_KEY = "auswertung.monatsbudget-usd";

/** Monatsbudget in USD (leer = kein Budget gesetzt). */
export function useBudget() {
  return useQuery({
    queryKey: ["settings", BUDGET_KEY],
    queryFn: async () => {
      const wert = await appSettings()
        .get(BUDGET_KEY)
        .catch(() => null);
      const zahl = Number(wert);
      return Number.isFinite(zahl) && zahl > 0 ? zahl : null;
    },
  });
}

export function useBudgetSetzen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (usd: number | null) =>
      appSettings().set(BUDGET_KEY, usd === null ? "" : String(usd)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", BUDGET_KEY] }),
  });
}

/** Kosten des laufenden Kalendermonats (für die Budget-Anzeige). */
export function useMonatskosten() {
  const jetzt = new Date();
  const monat = `${jetzt.getFullYear()}-${jetzt.getMonth() + 1}`;
  return useQuery({
    queryKey: ["auswertung", "monat", monat],
    queryFn: () => {
      const monatsanfang = new Date(jetzt.getFullYear(), jetzt.getMonth(), 1).getTime();
      return auswertungRepository().kpis(monatsanfang);
    },
    ...FRISCH,
  });
}
