// Job-Service (4.1): Repository-Singleton, Abbruch-Registry (AbortController) und Hooks.
// Jobs laufen im Webview; die DB hält Status/Fortschritt für Anzeige und Historie.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appDatenbank } from "./datenbank";
import { JobsRepository } from "@/db/repositories/jobs";

let repo: JobsRepository | undefined;

export function jobsRepository(): JobsRepository {
  repo ??= new JobsRepository(appDatenbank());
  return repo;
}

export const JOBS_KEY = ["jobs"] as const;

/** Laufende AbortController je Job-Id – nur im Speicher, stirbt mit der App. */
const abbrueche = new Map<number, AbortController>();

export function registriereJobAbbruch(jobId: number, controller: AbortController): void {
  abbrueche.set(jobId, controller);
}

export function jobAbbruchFreigeben(jobId: number): void {
  abbrueche.delete(jobId);
}

/** Bricht einen laufenden Job ab; der Job-Lauf selbst pflegt den DB-Status. */
export function jobAbbrechen(jobId: number): void {
  abbrueche.get(jobId)?.abort();
}

/** Jobliste (letzte 20) – pollt nur, solange etwas läuft. */
export function useJobs() {
  return useQuery({
    queryKey: JOBS_KEY,
    queryFn: () => jobsRepository().letzte(20),
    refetchInterval: (query) =>
      (query.state.data ?? []).some((j) => j.status === "laeuft") ? 500 : false,
  });
}

export function useJobAbbrechen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (jobId: number) => jobAbbrechen(jobId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: JOBS_KEY }),
  });
}
