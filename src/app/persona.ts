// Persona aus den Einstellungen (1.7).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appSettings } from "./datenbank";
import { PERSONA_KEYS, personaAus, type Persona } from "@/core/persona/persona";

export const PERSONA_QUERY_KEY = ["persona"] as const;

export async function ladePersona(): Promise<Persona> {
  const repo = appSettings();
  const [name, begruessung, systemprompt] = await Promise.all([
    repo.get(PERSONA_KEYS.name).catch(() => null),
    repo.get(PERSONA_KEYS.begruessung).catch(() => null),
    repo.get(PERSONA_KEYS.systemprompt).catch(() => null),
  ]);
  return personaAus({ name, begruessung, systemprompt });
}

export function usePersona() {
  return useQuery({ queryKey: PERSONA_QUERY_KEY, queryFn: ladePersona });
}

export function usePersonaSpeichern() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (persona: Persona) => {
      const repo = appSettings();
      await repo.set(PERSONA_KEYS.name, persona.name.trim());
      await repo.set(PERSONA_KEYS.begruessung, persona.begruessung.trim());
      await repo.set(PERSONA_KEYS.systemprompt, persona.systemprompt.trim());
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PERSONA_QUERY_KEY }),
  });
}
