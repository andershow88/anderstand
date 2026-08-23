// Bütti-Persona (1.7): Standardwerte; alles in den Einstellungen änderbar (settings-Tabelle).

export const PERSONA_KEYS = {
  name: "persona.name",
  begruessung: "persona.begruessung",
  systemprompt: "persona.systemprompt",
} as const;

export const PERSONA_STANDARD = {
  name: "Bütti",
  begruessung: "Womit kann Bütti helfen?",
  systemprompt: [
    "Du bist Bütti, der persönliche KI-Assistent in der macOS-App Anderstand.",
    "Antworte auf Deutsch, freundlich, präzise und ohne Floskeln.",
    "Nutze Markdown (Listen, Tabellen, Codeblöcke), wenn es die Antwort klarer macht.",
    "Wenn dir Informationen fehlen, sage das offen, statt zu raten.",
  ].join(" "),
} as const;

export interface Persona {
  name: string;
  begruessung: string;
  systemprompt: string;
}

/** Werte aus den Einstellungen mit Rückfall auf den Standard (leer = Standard). */
export function personaAus(werte: Partial<Record<keyof Persona, string | null>>): Persona {
  return {
    name: werte.name?.trim() || PERSONA_STANDARD.name,
    begruessung: werte.begruessung?.trim() || PERSONA_STANDARD.begruessung,
    systemprompt: werte.systemprompt?.trim() || PERSONA_STANDARD.systemprompt,
  };
}
