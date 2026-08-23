// App-Service Prompt-Vorlagen (1.8).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isTauri } from "@tauri-apps/api/core";
import { appDatenbank } from "./datenbank";
import { PromptsRepository } from "@/db/repositories/prompts";

let repo: PromptsRepository | undefined;

export function promptsRepository(): PromptsRepository {
  repo ??= new PromptsRepository(appDatenbank());
  return repo;
}

export const PROMPTS_QUERY_KEY = ["prompts"] as const;

export function usePrompts() {
  return useQuery({
    queryKey: PROMPTS_QUERY_KEY,
    queryFn: () => promptsRepository().alle(),
    enabled: isTauri(),
  });
}

export function usePromptMutationen() {
  const queryClient = useQueryClient();
  const invalidieren = () => queryClient.invalidateQueries({ queryKey: PROMPTS_QUERY_KEY });
  return {
    anlegen: useMutation({
      mutationFn: (w: { name: string; inhalt: string; kategorie: string }) =>
        promptsRepository().anlegen(w.name, w.inhalt, w.kategorie),
      onSuccess: invalidieren,
    }),
    loeschen: useMutation({
      mutationFn: (id: number) => promptsRepository().loeschen(id),
      onSuccess: invalidieren,
    }),
  };
}
