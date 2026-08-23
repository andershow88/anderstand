import { describe, expect, it } from "vitest";
import { PASSWORT_STANDARD, passwoerterErzeugen, passwortErzeugen } from "./passwort";

describe("passwortErzeugen (Merkuly-Sets)", () => {
  it("erzeugt verwechslungsarme Passwörter mit allen Pflichtklassen", () => {
    for (let i = 0; i < 20; i++) {
      const p = passwortErzeugen({ laenge: 16, sonderzeichen: true });
      expect(p).toHaveLength(16);
      expect(p).toMatch(/[a-km-np-z]/); // klein ohne l, o
      expect(p).toMatch(/[A-HJ-NP-Z]/); // groß ohne I, O
      expect(p).toMatch(/[2-9]/); // Ziffern ohne 0, 1
      expect(p).toMatch(/[-_!$%&*+?]/);
      expect(p).not.toMatch(/[lIO01]/); // verwechselbare Zeichen ausgeschlossen
    }
  });

  it("respektiert sonderzeichen=false und klemmt die Länge auf 8–64", () => {
    const ohne = passwortErzeugen({ laenge: 100, sonderzeichen: false });
    expect(ohne).toHaveLength(64);
    expect(ohne).toMatch(/^[a-zA-Z0-9]+$/);
    expect(passwortErzeugen({ laenge: 1, sonderzeichen: true })).toHaveLength(8);
  });

  it("nutzt die injizierte Zufallsquelle deterministisch", () => {
    let zaehler = 0;
    const fest = (b: Uint32Array) => {
      b[0] = zaehler++;
    };
    const a = passwortErzeugen(PASSWORT_STANDARD, fest);
    zaehler = 0;
    const b = passwortErzeugen(PASSWORT_STANDARD, fest);
    expect(a).toBe(b);
  });

  it("erzeugt mehrere Passwörter und klemmt die Anzahl auf 1–10", () => {
    expect(passwoerterErzeugen(5)).toHaveLength(5);
    expect(passwoerterErzeugen(99)).toHaveLength(10);
    expect(new Set(passwoerterErzeugen(10)).size).toBeGreaterThan(1);
  });
});
