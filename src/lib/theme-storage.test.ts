import { afterEach, describe, expect, it, vi } from "vitest";
import { loadThemeChoice, saveThemeChoice } from "./theme-storage";

/** Gespeichertes Format: Schlüssel, den die Migration in die settings-Tabelle (0.4) lesen muss. */
const SCHLUESSEL = "anderstand.theme";

function fakeStorage(
  initial: Record<string, string> = {},
  fehler: { lesen?: boolean; schreiben?: boolean } = {},
) {
  const daten = new Map(Object.entries(initial));
  return {
    daten,
    getItem: (key: string): string | null => {
      if (fehler.lesen) throw new Error("Speicher gesperrt");
      return daten.get(key) ?? null;
    },
    setItem: (key: string, value: string): void => {
      if (fehler.schreiben) throw new Error("Speicher voll");
      daten.set(key, value);
    },
  };
}

function mitStorage(storage: ReturnType<typeof fakeStorage>) {
  vi.stubGlobal("window", { localStorage: storage });
  return storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadThemeChoice", () => {
  it("liest eine gespeicherte Auswahl unter anderstand.theme", () => {
    mitStorage(fakeStorage({ [SCHLUESSEL]: "dark" }));
    expect(loadThemeChoice()).toBe("dark");
  });

  it("fällt ohne Eintrag auf System zurück", () => {
    mitStorage(fakeStorage());
    expect(loadThemeChoice()).toBe("system");
  });

  it("fällt bei ungültigem gespeichertem Wert auf System zurück", () => {
    mitStorage(fakeStorage({ [SCHLUESSEL]: "blau" }));
    expect(loadThemeChoice()).toBe("system");
  });

  it("fällt auf System zurück, wenn der Speicher beim Lesen wirft", () => {
    mitStorage(fakeStorage({}, { lesen: true }));
    expect(loadThemeChoice()).toBe("system");
  });
});

describe("saveThemeChoice", () => {
  it("speichert die Auswahl unter anderstand.theme", () => {
    const storage = mitStorage(fakeStorage());
    saveThemeChoice("light");
    expect(storage.daten.get(SCHLUESSEL)).toBe("light");
  });

  it("wirft nicht, wenn der Speicher nicht schreibbar ist", () => {
    mitStorage(fakeStorage({}, { schreiben: true }));
    expect(() => saveThemeChoice("dark")).not.toThrow();
  });
});
