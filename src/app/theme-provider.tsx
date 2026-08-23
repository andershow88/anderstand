import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { resolveTheme, type ThemeChoice } from "@/core/theme/theme";
import {
  DARK_MEDIA_QUERY,
  applyResolvedTheme,
  getSystemPrefersDark,
  syncWindowTheme,
} from "@/lib/theme-dom";
import { ThemeContext, type ThemeContextValue } from "./theme-context";
import type { ThemeSpeicher } from "./theme-speicher";

export function ThemeProvider({
  anfangswahl,
  speicher,
  children,
}: {
  /** Vor dem ersten Rendern geladene Auswahl (main.tsx). */
  anfangswahl: ThemeChoice;
  speicher: ThemeSpeicher;
  children: ReactNode;
}) {
  const [choice, setChoice] = useState<ThemeChoice>(anfangswahl);
  const [systemPrefersDark, setSystemPrefersDark] = useState(getSystemPrefersDark);

  // Systemeinstellung live verfolgen (Systemeinstellungen → Erscheinungsbild)
  useEffect(() => {
    const media = window.matchMedia(DARK_MEDIA_QUERY);
    const onChange = (event: MediaQueryListEvent) => setSystemPrefersDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const resolved = resolveTheme(choice, systemPrefersDark);

  useEffect(() => {
    applyResolvedTheme(resolved);
    let aktiv = true;
    syncWindowTheme(choice)
      .then(() => {
        // setTheme wirkt app-weit: Nach Rückkehr zu „System" spiegelt matchMedia wieder das System.
        if (aktiv && choice === "system") setSystemPrefersDark(getSystemPrefersDark());
      })
      .catch((error: unknown) => {
        console.warn("Fenster-Erscheinungsbild konnte nicht gesetzt werden:", error);
      });
    return () => {
      aktiv = false;
    };
  }, [resolved, choice]);

  const setTheme = useCallback(
    (next: ThemeChoice) => {
      setChoice(next);
      speicher.speichern(next).catch((error: unknown) => {
        console.warn("Theme-Auswahl konnte nicht gespeichert werden:", error);
      });
    },
    [speicher],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ choice, resolved, setTheme }),
    [choice, resolved, setTheme],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}
