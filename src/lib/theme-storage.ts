// Persistenz der Theme-Auswahl. Übergangslösung über localStorage –
// ab Aufgabe 0.4 wandert das in die `settings`-Tabelle (Repository).
import { DEFAULT_THEME_CHOICE, parseThemeChoice, type ThemeChoice } from "@/core/theme/theme";

const STORAGE_KEY = "anderstand.theme";

export function loadThemeChoice(): ThemeChoice {
  try {
    return parseThemeChoice(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_CHOICE;
  }
}

export function saveThemeChoice(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Speicher nicht verfügbar (z. B. privater Modus) – Auswahl gilt dann nur für diese Sitzung.
  }
}
