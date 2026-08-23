import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { migrationenAnwenden, testDatenbank } from "../testing/node-sqlite-proxy";
import { SETTING_KEYS, SettingsRepository } from "./settings";
import { DatabaseSync } from "node:sqlite";

let repo: SettingsRepository;
let db: DatabaseSync;
let jetzt: Date;

beforeEach(() => {
  jetzt = new Date("2026-08-23T12:00:00.000Z");
  const t = testDatenbank();
  db = t.db;
  repo = new SettingsRepository(createDb(t.proxy), () => jetzt);
});

describe("Migrationen (node:sqlite)", () => {
  it("lassen sich einspielen und legen die settings-Tabelle an", () => {
    const spalten = db
      .prepare("SELECT name FROM pragma_table_info('settings') ORDER BY cid")
      .all()
      .map((z) => z.name);
    expect(spalten).toEqual(["key", "value", "updated_at"]);
  });

  it("werden in Journal-Reihenfolge angewandt", () => {
    const frisch = new DatabaseSync(":memory:");
    expect(migrationenAnwenden(frisch)).toEqual([
      "0000_settings",
      "0001_request-log",
      "0002_chat",
      "0003_chat-fts",
      "0004_models",
      "0005_suggestions",
      "0006_suggestions-seed",
      "0007_prompts",
      "0008_bilder",
      "0009_wissensbasis",
      "0010_chunks-unique",
      "0011_voice",
      "0012_voice-seed",
      "0013_mail",
    ]);
  });
});

describe("SettingsRepository", () => {
  it("liefert null für unbekannte Schlüssel", async () => {
    expect(await repo.get("gibt.es.nicht")).toBeNull();
  });

  it("speichert und liest Werte, inklusive Zeitstempel", async () => {
    await repo.set(SETTING_KEYS.theme, "dark");
    expect(await repo.get(SETTING_KEYS.theme)).toBe("dark");
    const zeile = db
      .prepare("SELECT updated_at FROM settings WHERE key = ?")
      .get(SETTING_KEYS.theme);
    expect(zeile?.updated_at).toBe(jetzt.getTime());
  });

  it("überschreibt vorhandene Schlüssel statt Duplikate anzulegen und zieht updated_at nach", async () => {
    await repo.set("a", "1");
    jetzt = new Date("2026-08-23T13:30:00.000Z");
    await repo.set("a", "2");
    expect(await repo.get("a")).toBe("2");
    expect(db.prepare("SELECT COUNT(*) AS n FROM settings").get()?.n).toBe(1);
    expect(db.prepare("SELECT updated_at FROM settings WHERE key = 'a'").get()?.updated_at).toBe(
      jetzt.getTime(),
    );
  });

  it("liefert alle Einträge als Objekt und löscht einzelne", async () => {
    await repo.set("a", "1");
    await repo.set("b", "2");
    expect(await repo.getAll()).toEqual({ a: "1", b: "2" });
    await repo.remove("a");
    expect(await repo.getAll()).toEqual({ b: "2" });
  });
});
