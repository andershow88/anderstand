import { describe, expect, it } from "vitest";
import { PERSONA_STANDARD, personaAus } from "./persona";

describe("personaAus", () => {
  it("fällt bei leeren Werten auf den Bütti-Standard zurück", () => {
    const p = personaAus({ name: "  ", begruessung: null, systemprompt: undefined });
    expect(p).toEqual(PERSONA_STANDARD);
    expect(p.systemprompt).toContain("Bütti");
    expect(p.systemprompt).toContain("Deutsch");
  });

  it("übernimmt gesetzte Werte", () => {
    const p = personaAus({
      name: "Assistentin",
      begruessung: "Hallo!",
      systemprompt: "Sei knapp.",
    });
    expect(p).toEqual({ name: "Assistentin", begruessung: "Hallo!", systemprompt: "Sei knapp." });
  });
});
