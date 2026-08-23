// Anwenden des Themes auf Dokument und natives Fenster.
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { ResolvedTheme, ThemeChoice } from "@/core/theme/theme";

export const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export function getSystemPrefersDark(): boolean {
  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

/** Setzt die `.dark`-Klasse (shadcn-Variante) und das `color-scheme` auf dem Wurzelelement. */
export function applyResolvedTheme(theme: ResolvedTheme): void {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

/**
 * Gleicht das Erscheinungsbild des nativen Fensters an (Traffic-Lights, Vibrancy-Material).
 * Außerhalb von Tauri (Vitest, Browser-Vorschau) ist das ein No-op.
 */
export async function syncWindowTheme(choice: ThemeChoice): Promise<void> {
  if (!isTauri()) return;
  await getCurrentWindow().setTheme(choice === "system" ? null : choice);
}
