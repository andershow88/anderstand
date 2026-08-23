// Auswertung (7.1): Kennzahlen müssen mit request_log übereinstimmen (Akzeptanzkriterium).
import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { AuswertungRepository, RequestLogRepository } from "./request-log";

let log: RequestLogRepository;
let auswertung: AuswertungRepository;

const TAG_MS = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  const { proxy } = testDatenbank();
  const db = createDb(proxy);
  log = new RequestLogRepository(db);
  auswertung = new AuswertungRepository(db);
  const eintrag = (
    tageZurueck: number,
    feature: string,
    modell: string,
    preisUsd: number | null,
    erfolg = true,
  ) =>
    log.eintragen({
      zeitpunkt: new Date(Date.now() - tageZurueck * TAG_MS),
      feature,
      provider: "openai",
      modell,
      erfolg,
      tokensEingabe: 100,
      tokensAusgabe: 50,
      tokensCache: 10,
      preisUsd,
      dauerMs: 1200,
    });
  await eintrag(0, "chat", "gpt-5.5-2026-04-23", 0.01);
  await eintrag(0, "chat", "gpt-5.5-2026-04-23", 0.02, false);
  await eintrag(1, "witz", "gpt-5.5-mini", 0.001);
  await eintrag(40, "chat", "gpt-5.5-2026-04-23", 5); // außerhalb 30 Tage
});

describe("AuswertungRepository", () => {
  it("liefert KPIs, die mit request_log übereinstimmen", async () => {
    const alle = await auswertung.kpis(0);
    expect(alle.anfragen).toBe(4);
    expect(alle.fehler).toBe(1);
    expect(alle.tokensEingabe).toBe(400);
    expect(alle.tokensAusgabe).toBe(200);
    expect(alle.kostenUsd).toBeCloseTo(5.031, 6);

    const letzte30 = await auswertung.kpis(Date.now() - 30 * TAG_MS);
    expect(letzte30.anfragen).toBe(3);
    expect(letzte30.kostenUsd).toBeCloseTo(0.031, 6);
  });

  it("gruppiert je Tag aufsteigend", async () => {
    const tage = await auswertung.proTag(30);
    expect(tage).toHaveLength(2);
    expect(tage[0].tag < tage[1].tag).toBe(true);
    expect(tage[1].anfragen).toBe(2);
    expect(tage[1].tokens).toBe(300);
  });

  it("summiert je Modell (teuerste zuerst) und je Feature mit Drill-down", async () => {
    const modelle = await auswertung.proModell(0);
    expect(modelle[0].schluessel).toBe("gpt-5.5-2026-04-23");
    expect(modelle[0].anfragen).toBe(3);
    expect(modelle[0].kostenUsd).toBeCloseTo(5.03, 6);
    expect(modelle[1].schluessel).toBe("gpt-5.5-mini");

    const features = await auswertung.proFeature(0);
    expect(features.map((f) => f.schluessel)).toEqual(["chat", "witz"]);
    const drill = await auswertung.modelleFuerFeature("chat", 0);
    expect(drill).toHaveLength(1);
    expect(drill[0].anfragen).toBe(3);
  });

  it("übersteht NULL-Preise (unbekannte Tarife) ohne NaN", async () => {
    await log.eintragen({
      zeitpunkt: new Date(),
      feature: "chat",
      provider: "xai",
      modell: "grok-5",
      erfolg: true,
      tokensEingabe: null,
      tokensAusgabe: null,
      tokensCache: null,
      preisUsd: null,
      dauerMs: 100,
    });
    const kpis = await auswertung.kpis(0);
    expect(kpis.anfragen).toBe(5);
    expect(Number.isFinite(kpis.kostenUsd)).toBe(true);
  });
});
