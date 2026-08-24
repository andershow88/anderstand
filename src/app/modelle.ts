// App-Service für die Modellverwaltung (1.3).
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appDatenbank } from "./datenbank";
import { appSettings } from "./datenbank";
import { ModelleRepository } from "@/db/repositories/modelle";
import type { ModelEintrag } from "@/db/schema";

let repo: ModelleRepository | undefined;

export function modelleRepository(): ModelleRepository {
  repo ??= new ModelleRepository(appDatenbank());
  return repo;
}

export const MODELLE_KEY = ["modelle"] as const;
export const STANDARD_MODELL_KEY = "chat.standardmodell";

export function useModelle() {
  return useQuery({ queryKey: MODELLE_KEY, queryFn: () => modelleRepository().liste() });
}

export function useAktiveTextmodelle() {
  return useQuery({
    queryKey: [...MODELLE_KEY, "text-aktiv"],
    queryFn: () => modelleRepository().aktiveTextmodelle(),
  });
}

export function useModellMutationen() {
  const queryClient = useQueryClient();
  const invalidieren = () => queryClient.invalidateQueries({ queryKey: MODELLE_KEY });
  const anlegen = useMutation({
    mutationFn: (eintrag: Omit<ModelEintrag, "id" | "reihenfolge">) =>
      modelleRepository().anlegen(eintrag),
    onSuccess: invalidieren,
    onError: (fehler) =>
      toast.error(
        fehler instanceof Error ? fehler.message : "Modell konnte nicht angelegt werden.",
      ),
  });
  const aktualisieren = useMutation({
    mutationFn: ({ id, ...aenderung }: { id: number } & Partial<Omit<ModelEintrag, "id">>) =>
      modelleRepository().aktualisieren(id, aenderung),
    onSuccess: invalidieren,
  });
  const loeschen = useMutation({
    mutationFn: (id: number) => modelleRepository().loeschen(id),
    onSuccess: invalidieren,
  });
  const verschieben = useMutation({
    // scope serialisiert schnelle Doppelklicks, damit sich Swaps nicht überlappen
    scope: { id: "modelle-verschieben" },
    mutationFn: ({ id, richtung }: { id: number; richtung: "hoch" | "runter" }) =>
      modelleRepository().verschieben(id, richtung),
    onSuccess: invalidieren,
  });
  return { anlegen, aktualisieren, loeschen, verschieben };
}

export function useStandardModell() {
  return useQuery({
    queryKey: ["settings", STANDARD_MODELL_KEY],
    queryFn: () => appSettings().get(STANDARD_MODELL_KEY),
  });
}

export function useStandardModellSetzen() {
  const queryClient = useQueryClient();
  return useMutation({
    // Gespeichert wird die Modell-ID: nur sie unterscheidet gleichnamige Modelle
    // verschiedener Anbieter (Altwerte mit technischem Namen werden weiter erkannt)
    mutationFn: (modellId: string) => appSettings().set(STANDARD_MODELL_KEY, modellId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", STANDARD_MODELL_KEY] }),
  });
}
