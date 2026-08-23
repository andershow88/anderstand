import { describe, expect, it } from "vitest";
import { MODULE, STANDARD_ZIEL, ZIELE, modulNachId, modulNachPfad, zielNachId } from "./module";
import { VORSCHLAEGE, vorschlaegeFuer } from "./vorschlaege";

describe("MODULE", () => {
  it("hat eindeutige Ids und Pfade", () => {
    const ids = MODULE.map((m) => m.id);
    const pfade = MODULE.map((m) => m.pfad);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(pfade).size).toBe(pfade.length);
  });

  it("beginnt mit dem Start auf „/“ und führt alle Module aus docs/03 auf", () => {
    expect(MODULE[0]).toMatchObject({ id: "start", pfad: "/" });
    const erwartet = [
      "chat",
      "dokumente",
      "url",
      "bildstudio",
      "wissensbasis",
      "werkzeuge",
      "witz",
      "mail",
      "handelsregister",
      "voice",
    ];
    expect(MODULE.filter((m) => m.gruppe === "modul").map((m) => m.id)).toEqual(erwartet);
    expect(MODULE.filter((m) => m.gruppe === "unten").map((m) => m.id)).toEqual([
      "auswertung",
      "einstellungen",
      "system",
    ]);
  });

  it("findet Module nach Id und Pfad", () => {
    expect(modulNachId("chat").pfad).toBe("/chat");
    expect(modulNachPfad("/einstellungen")?.id).toBe("einstellungen");
    expect(modulNachPfad("/gibt-es-nicht")).toBeUndefined();
  });
});

describe("ZIELE", () => {
  it("zeigen alle auf ein vorhandenes Modul und haben Platzhaltertexte", () => {
    for (const ziel of ZIELE) {
      expect(modulNachId(ziel.modul).id).toBe(ziel.modul);
      expect(ziel.platzhalter).toMatch(/\S/);
      expect(ziel.hinweis).toMatch(/\S/);
    }
    expect(new Set(ZIELE.map((z) => z.id)).size).toBe(ZIELE.length);
  });

  it("hat Chat als Standardziel", () => {
    expect(zielNachId(STANDARD_ZIEL).modul).toBe("chat");
  });

  it("ordnet jedes Ziel dem richtigen Modul zu (Kernregel der Eingabekarte)", () => {
    expect(ZIELE.map((z) => [z.id, z.modul])).toEqual([
      ["chat", "chat"],
      ["dokument", "dokumente"],
      ["url", "url"],
      ["bild", "bildstudio"],
      ["wissensbasis", "wissensbasis"],
      ["werkzeuge", "werkzeuge"],
      ["witz", "witz"],
    ]);
  });

  it("verlangt nur bei Werkzeugen keine Eingabe (Merkuly springt dort direkt)", () => {
    expect(ZIELE.filter((z) => !z.eingabeNoetig).map((z) => z.id)).toEqual(["werkzeuge"]);
  });
});

describe("Vorschläge", () => {
  it("liefern je Ziel höchstens sechs Chips und für unbekannte Ziele keine", () => {
    for (const ziel of ZIELE) {
      const chips = vorschlaegeFuer(ziel.id);
      expect(chips.length).toBeLessThanOrEqual(6);
      expect(new Set(chips).size).toBe(chips.length);
    }
    expect(vorschlaegeFuer("werkzeuge")).toEqual([]);
    // Regel statt Datenkopie: Jeder Schlüssel ist ein gültiges Ziel, jede Liste hat 4–6 Chips (docs/03 §2).
    for (const [ziel, chips] of Object.entries(VORSCHLAEGE)) {
      expect(ZIELE.some((z) => z.id === ziel)).toBe(true);
      expect(chips.length).toBeGreaterThanOrEqual(4);
      expect(chips.length).toBeLessThanOrEqual(6);
    }
  });
});
