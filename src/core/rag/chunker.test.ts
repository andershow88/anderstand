import { describe, expect, it } from "vitest";
import { CHUNK_OVERLAP_ZEICHEN, chunken, schaetzeSeite } from "./chunker";

describe("chunken", () => {
  it("liefert kurzen Text als einen Chunk und überspringt leere Eingaben", () => {
    expect(chunken("Hallo Welt")).toEqual([{ text: "Hallo Welt", startIndex: 0 }]);
    expect(chunken("")).toEqual([]);
    expect(chunken("   \n  ", 10, 2)).toEqual([]);
  });

  it("zerlegt langen Text mit Overlap und schneidet an Wortgrenzen", () => {
    const wort = "Silbe ";
    const text = wort.repeat(1200).trim(); // ~7200 Zeichen
    const chunks = chunken(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.text.length).toBeLessThanOrEqual(3200);
      // An Wortgrenzen geschnitten: kein abgeschnittenes Wort am Ende
      expect(c.text.endsWith("Silbe")).toBe(true);
    }
    // Overlap: der zweite Chunk beginnt vor dem Ende des ersten
    const erstesEnde = chunks[0].startIndex + chunks[0].text.length;
    expect(chunks[1].startIndex).toBeLessThan(erstesEnde);
    expect(erstesEnde - chunks[1].startIndex).toBeLessThanOrEqual(CHUNK_OVERLAP_ZEICHEN + 200);
  });

  it("kommt bei Text ohne Wortgrenzen nicht ins Stocken", () => {
    const text = "x".repeat(7000);
    const chunks = chunken(text, 3200, 600);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].text.length).toBe(3200);
    expect(chunks[1].startIndex).toBe(2600); // 3200 - 600 Overlap
  });

  it("normalisiert ungültige Parameter wie die Referenz", () => {
    const text = "a".repeat(100);
    // overlap >= groesse → Overlap 0
    const chunks = chunken(text, 40, 50);
    expect(chunks.map((c) => c.startIndex)).toEqual([0, 40, 80]);
  });
});

describe("schaetzeSeite", () => {
  it("schätzt linear und deckelt auf die Seitenzahl", () => {
    expect(schaetzeSeite(0, 1000, 10)).toBe(1);
    expect(schaetzeSeite(500, 1000, 10)).toBe(6);
    expect(schaetzeSeite(999, 1000, 10)).toBe(10);
    expect(schaetzeSeite(0, 1000, null)).toBeNull();
    expect(schaetzeSeite(0, 0, 10)).toBeNull();
  });
});
