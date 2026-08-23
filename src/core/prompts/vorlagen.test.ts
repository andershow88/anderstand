import { describe, expect, it } from "vitest";
import { passtZurEingabe, platzhalterIn } from "./vorlagen";

describe("Prompt-Vorlagen", () => {
  it("findet Platzhalter eindeutig", () => {
    expect(platzhalterIn("Übersetze {Text} nach {Sprache}. {Text} bitte wörtlich.")).toEqual([
      "{Text}",
      "{Sprache}",
    ]);
    expect(platzhalterIn("ohne")).toEqual([]);
  });

  it("filtert den /-Schnellzugriff", () => {
    expect(passtZurEingabe("Übersetzen", "/")).toBe(true);
    expect(passtZurEingabe("Übersetzen", "/über")).toBe(true);
    expect(passtZurEingabe("Übersetzen", "/zusammen")).toBe(false);
  });
});
