// Wo die Theme-Auswahl liegt: in Tauri in der settings-Tabelle, im Browser (Vorschau) im localStorage.
import { parseThemeChoice, type ThemeChoice } from "@/core/theme/theme";
import { SETTING_KEYS, type SettingsRepository } from "@/db/repositories/settings";
import { loadThemeChoice, saveThemeChoice } from "@/lib/theme-storage";

export interface ThemeSpeicher {
  laden(): Promise<ThemeChoice>;
  speichern(choice: ThemeChoice): Promise<void>;
}

export function settingsThemeSpeicher(repo: SettingsRepository): ThemeSpeicher {
  return {
    laden: async () => parseThemeChoice(await repo.get(SETTING_KEYS.theme)),
    speichern: (choice) => repo.set(SETTING_KEYS.theme, choice),
  };
}

export function localStorageThemeSpeicher(): ThemeSpeicher {
  return {
    laden: async () => loadThemeChoice(),
    speichern: async (choice) => saveThemeChoice(choice),
  };
}
