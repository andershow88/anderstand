// Vorschlags-Chips aus der Datenbank (1.7) mit Fallback auf die festen Startwerte (Browser-Vorschau).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { appDatenbank } from "./datenbank";
import { vorschlaegeFuer } from "@/core/shell/vorschlaege";
import { VorschlaegeRepository } from "@/db/repositories/vorschlaege";
import type { ZielId } from "@/core/shell/module";

let repo: VorschlaegeRepository | undefined;

export function vorschlaegeRepository(): VorschlaegeRepository {
  repo ??= new VorschlaegeRepository(appDatenbank());
  return repo;
}

export const VORSCHLAEGE_QUERY_KEY = ["vorschlaege"] as const;

export function useVorschlaege(ziel: ZielId) {
  return useQuery({
    queryKey: [...VORSCHLAEGE_QUERY_KEY, ziel],
    queryFn: async () => {
      if (!isTauri()) return [...vorschlaegeFuer(ziel)];
      const zeilen = await vorschlaegeRepository().fuerBereich(ziel);
      return zeilen.map((z) => z.text);
    },
  });
}

export function useAlleVorschlaege() {
  return useQuery({
    queryKey: [...VORSCHLAEGE_QUERY_KEY, "alle"],
    queryFn: () => vorschlaegeRepository().alle(),
    enabled: isTauri(),
  });
}

export function useVorschlagMutationen() {
  const queryClient = useQueryClient();
  const invalidieren = () => queryClient.invalidateQueries({ queryKey: VORSCHLAEGE_QUERY_KEY });
  return {
    anlegen: useMutation({
      mutationFn: ({ bereich, text }: { bereich: string; text: string }) =>
        vorschlaegeRepository().anlegen(bereich, text),
      onSuccess: invalidieren,
    }),
    setzeAktiv: useMutation({
      mutationFn: ({ id, aktiv }: { id: number; aktiv: boolean }) =>
        vorschlaegeRepository().setzeAktiv(id, aktiv),
      onSuccess: invalidieren,
    }),
    loeschen: useMutation({
      mutationFn: (id: number) => vorschlaegeRepository().loeschen(id),
      onSuccess: invalidieren,
    }),
  };
}
