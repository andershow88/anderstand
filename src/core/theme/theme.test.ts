import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_CHOICE,
  THEME_CHOICES,
  THEME_LABELS,
  isThemeChoice,
  parseThemeChoice,
  resolveTheme,
} from "./theme";

describe("resolveTheme", () => {
  it("folgt bei „system“ der Systemeinstellung", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("ignoriert die Systemeinstellung bei fester Wahl", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("parseThemeChoice", () => {
  it("kennt genau die gespeicherten Werte system, light, dark", () => {
    expect(THEME_CHOICES).toEqual(["system", "light", "dark"]);
    expect(DEFAULT_THEME_CHOICE).toBe("system");
  });

  it("akzeptiert alle gültigen Werte", () => {
    for (const choice of THEME_CHOICES) {
      expect(parseThemeChoice(choice)).toBe(choice);
      expect(isThemeChoice(choice)).toBe(true);
    }
  });

  it("fällt bei Unbekanntem auf den Standard zurück", () => {
    expect(parseThemeChoice(undefined)).toBe(DEFAULT_THEME_CHOICE);
    expect(parseThemeChoice(null)).toBe(DEFAULT_THEME_CHOICE);
    expect(parseThemeChoice("blau")).toBe(DEFAULT_THEME_CHOICE);
    expect(parseThemeChoice(42)).toBe(DEFAULT_THEME_CHOICE);
    expect(isThemeChoice("DARK")).toBe(false);
  });
});

describe("THEME_LABELS", () => {
  it("hat für jede Auswahl eine deutsche Beschriftung", () => {
    expect(THEME_LABELS).toEqual({ system: "System", light: "Hell", dark: "Dunkel" });
  });
});
