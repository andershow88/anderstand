import { describe, expect, it } from "vitest";
import { PROVIDER, providerNachId } from "./provider";

describe("Anbieter-Register", () => {
  it("führt genau die Anbieter aus docs/05 §2 mit stabilen Ids", () => {
    expect(PROVIDER.map((p) => p.id)).toEqual([
      "openai",
      "azure-openai",
      "gemini",
      "xai",
      "elevenlabs",
      "fishaudio",
      "azure-speech",
      "openregister",
    ]);
  });

  it("hat für alle Chat-Anbieter einen Verbindungstest (1.4)", () => {
    expect(PROVIDER.filter((p) => p.testbar).map((p) => p.id)).toEqual([
      "openai",
      "azure-openai",
      "gemini",
      "xai",
    ]);
  });

  it("hat überall deutschen Zweck und Platzhalter", () => {
    for (const p of PROVIDER) {
      expect(p.name).toMatch(/\S/);
      expect(p.zweck).toMatch(/\S/);
      expect(p.keyPlatzhalter).toMatch(/\S/);
    }
    expect(providerNachId("openai").name).toBe("OpenAI");
  });
});
