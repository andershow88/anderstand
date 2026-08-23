import { createContext, useContext } from "react";
import type { ResolvedTheme, ThemeChoice } from "@/core/theme/theme";

export interface ThemeContextValue {
  /** Auswahl des Nutzers (System/Hell/Dunkel). */
  choice: ThemeChoice;
  /** Tatsächlich angewandtes Schema. */
  resolved: ResolvedTheme;
  setTheme: (choice: ThemeChoice) => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error("useTheme() muss innerhalb von <ThemeProvider> verwendet werden.");
  }
  return value;
}
