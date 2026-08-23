// App-Service für Verläufe: Repository-Singleton + TanStack-Query-Hooks.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appDatenbank } from "./datenbank";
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
  });
}

export function useVerlaufLoeschen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => sessionsRepository().loeschen(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: VERLAEUFE_KEY }),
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
