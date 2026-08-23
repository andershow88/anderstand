// App-Service für Verläufe: Repository-Singleton + TanStack-Query-Hooks.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useChatStore } from "./chat-store";
import { appDatenbank } from "./datenbank";
import { anhangLoeschen } from "@/lib/anhaenge";
import { SessionsRepository } from "@/db/repositories/sessions";

let repo: SessionsRepository | undefined;

export function sessionsRepository(): SessionsRepository {
  repo ??= new SessionsRepository(appDatenbank());
  return repo;
}

export const VERLAEUFE_KEY = ["verlaeufe"] as const;

export function useVerlaeufe() {
  return useQuery({
    queryKey: VERLAEUFE_KEY,
    queryFn: () => sessionsRepository().liste(),
  });
}

export function useNachrichten(sessionId: number | null) {
  return useQuery({
    queryKey: ["nachrichten", sessionId],
    queryFn: () => (sessionId === null ? [] : sessionsRepository().nachrichten(sessionId)),
    enabled: sessionId !== null,
  });
}

export function useVerlaufUmbenennen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, titel }: { id: number; titel: string }) =>
      sessionsRepository().umbenennen(id, titel),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VERLAEUFE_KEY }),
    onError: () => toast.error("Verlauf konnte nicht umbenannt werden."),
  });
}

export function useVerlaufLoeschen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      // Läuft gerade eine Antwort in dieser Session, zuerst abbrechen
      const laufend = useChatStore.getState().laufend;
      if (laufend?.sessionId === id) laufend.abbrechen();
      const repo = sessionsRepository();
      // Erst die DB, dann die Dateien unter files/ (Cascade entfernt nur Metadaten) –
      // Dateifehler hinterlassen höchstens Waisen für den Orphan-Sweep
      const pfade = await repo.anhangPfade(id);
      await repo.loeschen(id);
      await Promise.all(pfade.map((pfad) => anhangLoeschen(pfad).catch(() => {})));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VERLAEUFE_KEY }),
    onError: () => toast.error("Verlauf konnte nicht gelöscht werden."),
  });
}

export function useVerlaufssuche(begriff: string) {
  return useQuery({
    queryKey: ["verlaufssuche", begriff],
    queryFn: () => sessionsRepository().suche(begriff),
    enabled: begriff.trim().length >= 2,
    placeholderData: (alt) => alt,
  });
}
