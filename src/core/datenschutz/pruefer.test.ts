import { describe, expect, it } from "vitest";
import { prueferAktiv, pruefeSensibleDaten } from "./pruefer";

describe("pruefeSensibleDaten (Merkuly-Regeln)", () => {
  it("erkennt IBAN – auch mit Leerzeichen geschrieben", () => {
    expect(
      pruefeSensibleDaten("Meine IBAN ist DE02120300000000202051.").map((b) => b.kategorie),
    ).toContain("IBAN");
    expect(
      pruefeSensibleDaten("DE02 1203 0000 0000 2020 51 bitte prüfen").map((b) => b.kategorie),
    ).toContain("IBAN");
  });

  it("erkennt E-Mail, Telefon (+49 und keyword-gated), BIC, Nummern, Geburtsdatum, Vertraulich", () => {
    const kategorien = (t: string) => pruefeSensibleDaten(t).map((b) => b.kategorie);
    expect(kategorien("Schreib an max@example.org")).toContain("E-Mail");
    expect(kategorien("Ruf mich an: +49 89 123456")).toContain("Telefon");
    expect(kategorien("Tel: 089 / 123 456")).toContain("Telefon");
    expect(kategorien("BIC: DEUTDEFF500")).toContain("BIC/SWIFT");
    expect(kategorien("Kundennummer: 4711-X")).toContain("Nummer");
    expect(kategorien("geboren am 01.02.1990")).toContain("Geburtsdatum");
    expect(kategorien("Das ist streng vertraulich!")).toContain("Vertraulich-Marker");
    expect(kategorien("nur fuer den internen Gebrauch")).toContain("Vertraulich-Marker");
  });

  it("bleibt bei harmlosen Fach-Queries still (konservativ, keyword-gated)", () => {
    expect(pruefeSensibleDaten("Wie sortiere ich eine Liste in TypeScript?")).toEqual([]);
    expect(pruefeSensibleDaten("Nenne 123456 Beispiele")).toEqual([]);
    expect(pruefeSensibleDaten("")).toEqual([]);
  });

  it("liefert je Kategorie höchstens einen Fund und kürzt Fundstellen", () => {
    const befunde = pruefeSensibleDaten("a@b.de und c@d.de");
    expect(befunde.filter((b) => b.kategorie === "E-Mail")).toHaveLength(1);
    const lang = pruefeSensibleDaten(`Mail: ${"x".repeat(50)}@example.org`);
    expect(lang[0].fundstelle.endsWith("…")).toBe(true);
    expect(lang[0].fundstelle.length).toBeLessThanOrEqual(41);
  });
});

describe("prueferAktiv", () => {
  it("ist standardmäßig an und nur mit „aus“ deaktiviert", () => {
    expect(prueferAktiv(null)).toBe(true);
    expect(prueferAktiv("")).toBe(true);
    expect(prueferAktiv("an")).toBe(true);
    expect(prueferAktiv("aus")).toBe(false);
  });
});
