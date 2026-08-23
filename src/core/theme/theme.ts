// Theme-Logik (UI-frei, testbar): Nutzerwahl → tatsächlich angewandtes Farbschema.

/** Was der Nutzer wählen kann: dem System folgen oder fest Hell/Dunkel. */
export const THEME_CHOICES = ["system", "light", "dark"] as const;
export type ThemeChoice = (typeof THEME_CHOICES)[number];

/** Was am Ende gerendert wird. */
export type ResolvedTheme = "light" | "dark";

export const DEFAULT_THEME_CHOICE: ThemeChoice = "system";

/** Deutsche Beschriftungen für die Oberfläche. */
export const THEME_LABELS: Readonly<Record<ThemeChoice, string>> = {
  system: "System",
  light: "Hell",
  dark: "Dunkel",
};

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return typeof value === "string" && (THEME_CHOICES as readonly string[]).includes(value);
}

/** Liest eine gespeicherte Auswahl tolerant ein – Unbekanntes fällt auf „System" zurück. */
export function parseThemeChoice(value: unknown): ThemeChoice {
  return isThemeChoice(value) ? value : DEFAULT_THEME_CHOICE;
}

/** Löst die Auswahl gegen die Systemeinstellung auf. */
export function resolveTheme(choice: ThemeChoice, systemPrefersDark: boolean): ResolvedTheme {
  if (choice === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return choice;
}
