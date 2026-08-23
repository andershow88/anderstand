import { describe, expect, it } from "vitest";
import { settingsThemeSpeicher } from "./theme-speicher";
import { createDb } from "@/db/client";
import { SETTING_KEYS, SettingsRepository } from "@/db/repositories/settings";
import { testDatenbank } from "@/db/testing/node-sqlite-proxy";

describe("settingsThemeSpeicher", () => {
  it("liefert System, solange nichts gespeichert ist", async () => {
    const repo = new SettingsRepository(createDb(testDatenbank().proxy));
    expect(await settingsThemeSpeicher(repo).laden()).toBe("system");
  });

  it("speichert die Auswahl unter darstellung.theme und liest sie zurück", async () => {
    const repo = new SettingsRepository(createDb(testDatenbank().proxy));
    const speicher = settingsThemeSpeicher(repo);
    await speicher.speichern("dark");
    expect(await repo.get(SETTING_KEYS.theme)).toBe("dark");
    expect(await speicher.laden()).toBe("dark");
  });

  it("fällt bei ungültigem gespeichertem Wert auf System zurück", async () => {
    const repo = new SettingsRepository(createDb(testDatenbank().proxy));
    await repo.set(SETTING_KEYS.theme, "blau");
    expect(await settingsThemeSpeicher(repo).laden()).toBe("system");
  });
});
