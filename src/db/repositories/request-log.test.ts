import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { RequestLogRepository } from "./request-log";
import { DatabaseSync } from "node:sqlite";

let repo: RequestLogRepository;
let db: DatabaseSync;

beforeEach(() => {
  const t = testDatenbank();
  db = t.db;
  repo = new RequestLogRepository(createDb(t.proxy));
});

describe("RequestLogRepository", () => {
  it("schreibt eine Zeile mit Tokens und Preis", async () => {
    await repo.eintragen({
      zeitpunkt: new Date("2026-08-23T18:00:00.000Z"),
      feature: "chat",
      provider: "openai",
      modell: "gpt-test",
      erfolg: true,
      tokensEingabe: 12,
      tokensAusgabe: 3,
      tokensCache: 4,
      preisUsd: 0.000045,
      dauerMs: 577,
    });
    const zeile = db.prepare("SELECT * FROM request_log").get();
    expect(zeile).toMatchObject({
      feature: "chat",
      provider: "openai",
      modell: "gpt-test",
      erfolg: 1,
      tokens_eingabe: 12,
      tokens_ausgabe: 3,
      tokens_cache: 4,
      preis_usd: 0.000045,
      dauer_ms: 577,
    });
    expect(zeile?.zeitpunkt).toBe(new Date("2026-08-23T18:00:00.000Z").getTime());
  });

  it("erlaubt Fehlzeilen ohne Tokens/Preis und sortiert letzte() absteigend", async () => {
    await repo.eintragen({
      zeitpunkt: new Date("2026-08-23T18:00:00.000Z"),
      feature: "chat",
      provider: "openai",
      modell: "gpt-test",
      erfolg: false,
      tokensEingabe: null,
      tokensAusgabe: null,
      tokensCache: null,
      preisUsd: null,
      dauerMs: 42,
    });
    await repo.eintragen({
      zeitpunkt: new Date("2026-08-23T19:00:00.000Z"),
      feature: "witz",
      provider: "openai",
      modell: "gpt-test",
      erfolg: true,
      tokensEingabe: 1,
      tokensAusgabe: 2,
      tokensCache: 0,
      preisUsd: 0,
      dauerMs: 10,
    });
    const zeilen = await repo.letzte(10);
    expect(zeilen.map((z) => z.feature)).toEqual(["witz", "chat"]);
    expect(zeilen[1]).toMatchObject({ erfolg: false, preisUsd: null, tokensEingabe: null });
  });
});
