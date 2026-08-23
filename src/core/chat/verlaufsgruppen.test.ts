import { describe, expect, it } from "vitest";
import { gruppiere, verlaufsGruppe } from "./verlaufsgruppen";

const JETZT = new Date("2026-08-23T14:00:00"); // lokale Zeit

describe("verlaufsGruppe", () => {
  it("ordnet nach lokalen Kalendertagen zu", () => {
    expect(verlaufsGruppe(new Date("2026-08-23T00:05:00"), JETZT)).toBe("Heute");
    expect(verlaufsGruppe(new Date("2026-08-22T23:59:00"), JETZT)).toBe("Gestern");
    expect(verlaufsGruppe(new Date("2026-08-17T08:00:00"), JETZT)).toBe("Letzte 7 Tage");
    expect(verlaufsGruppe(new Date("2026-08-16T08:00:00"), JETZT)).toBe("Älter");
  });
});

describe("gruppiere", () => {
  it("liefert nur belegte Gruppen in fester Reihenfolge, Einträge stabil", () => {
    const eintraege = [
      { id: 1, zeit: new Date("2026-08-23T09:00:00") },
      { id: 2, zeit: new Date("2026-08-16T09:00:00") },
      { id: 3, zeit: new Date("2026-08-23T11:00:00") },
    ];
    const gruppen = gruppiere(eintraege, (e) => e.zeit, JETZT);
    expect(gruppen.map((g) => g.gruppe)).toEqual(["Heute", "Älter"]);
    expect(gruppen[0].eintraege.map((e) => e.id)).toEqual([1, 3]);
  });
});
