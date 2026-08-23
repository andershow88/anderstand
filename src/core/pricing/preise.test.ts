import { describe, expect, it } from "vitest";
import { TEXT_PREISE, berechnePreisUsd } from "./preise";

describe("berechnePreisUsd", () => {
  it("rechnet den Merkuly-OpenAI-Tarif nach (1,25 / 10,00 je 1M)", () => {
    expect(
      berechnePreisUsd("openai", "gpt-5.5-2026-04-23", {
        eingabe: 1_000_000,
        ausgabe: 100_000,
        cacheTreffer: 0,
      }),
    ).toBe(1.25 + 1.0);
  });

  it("nutzt den längsten Präfix-Treffer (grok-4.1-fast vor grok-4)", () => {
    const schnell = berechnePreisUsd("xai", "grok-4.1-fast-latest", {
      eingabe: MILLION,
      ausgabe: 0,
      cacheTreffer: 0,
    });
    const gross = berechnePreisUsd("xai", "grok-4-0709", {
      eingabe: MILLION,
      ausgabe: 0,
      cacheTreffer: 0,
    });
    expect(schnell).toBe(0.2);
    expect(gross).toBe(3.0);
  });

  it("verrechnet Azure-Cache-Eingabe rabattiert (gpt-5.4: 2,50/0,25/15,00)", () => {
    const preis = berechnePreisUsd("azure-openai", "gpt-5.4", {
      eingabe: 1_000_000,
      ausgabe: 0,
      cacheTreffer: 400_000,
    });
    // 600k frisch * 2,50 + 400k cache * 0,25 = 1,50 + 0,10
    expect(preis).toBe(1.6);
  });

  it("deckelt cacheTreffer auf die Eingabe und ignoriert Cache ohne Sondertarif", () => {
    expect(
      berechnePreisUsd("openai", "gpt-5.5-2026-04-23", {
        eingabe: 100,
        ausgabe: 0,
        cacheTreffer: 999,
      }),
    ).toBe(
      berechnePreisUsd("openai", "gpt-5.5-2026-04-23", {
        eingabe: 100,
        ausgabe: 0,
        cacheTreffer: 0,
      }),
    );
  });

  it("liefert null für unbekannte Modelle und 0 bei 0 Tokens", () => {
    expect(
      berechnePreisUsd("openai", "unbekannt", { eingabe: 10, ausgabe: 10, cacheTreffer: 0 }),
    ).toBeNull();
    expect(
      berechnePreisUsd("openai", "", { eingabe: 10, ausgabe: 10, cacheTreffer: 0 }),
    ).toBeNull();
    expect(berechnePreisUsd("xai", "grok-4", { eingabe: 0, ausgabe: 0, cacheTreffer: 0 })).toBe(0);
  });

  it("rundet auf 6 Nachkommastellen", () => {
    const preis = berechnePreisUsd("gemini", "gemini-2.5-flash-001", {
      eingabe: 7,
      ausgabe: 3,
      cacheTreffer: 0,
    });
    // 7*0,30/1M + 3*2,50/1M = 0,0000021 + 0,0000075 = 0,0000096 → 0,00001
    expect(preis).toBe(0.00001);
  });

  it("führt je Tarifzeile positive Preise und bekannte Provider", () => {
    for (const p of TEXT_PREISE) {
      expect(p.inputUsd).toBeGreaterThan(0);
      expect(p.outputUsd).toBeGreaterThan(0);
      if (p.cacheInputUsd !== undefined) expect(p.cacheInputUsd).toBeLessThan(p.inputUsd);
    }
  });
});

const MILLION = 1_000_000;
