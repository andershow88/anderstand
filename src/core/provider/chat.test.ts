import { describe, expect, it } from "vitest";
import { chatKomplett } from "./chat";
import { FakeProvider } from "./fake";

describe("FakeProvider + chatKomplett", () => {
  it("streamt die Antwort in Stücken und liefert den Verbrauch", async () => {
    const fake = new FakeProvider({
      antwort: "Hallo, ich bin Bütti.",
      stueckGroesse: 4,
      verbrauch: { eingabe: 10, ausgabe: 7, cacheTreffer: 0 },
    });
    const stuecke: string[] = [];
    for await (const e of fake.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "test" })) {
      if (e.art === "delta") stuecke.push(e.text);
    }
    expect(stuecke.length).toBeGreaterThan(1);
    expect(stuecke.join("")).toBe("Hallo, ich bin Bütti.");

    const ganz = await chatKomplett(fake, [{ rolle: "user", inhalt: "Hi" }], { modell: "test" });
    expect(ganz.text).toBe("Hallo, ich bin Bütti.");
    expect(ganz.verbrauch).toEqual({ eingabe: 10, ausgabe: 7, cacheTreffer: 0 });
    expect(fake.aufrufe).toHaveLength(2);
  });

  it("bricht bei AbortSignal ab", async () => {
    const fake = new FakeProvider({ antwort: "x".repeat(100) });
    const controller = new AbortController();
    const lauf = (async () => {
      let anzahl = 0;
      for await (const e of fake.chat([{ rolle: "user", inhalt: "Hi" }], {
        modell: "test",
        signal: controller.signal,
      })) {
        if (e.art === "delta" && ++anzahl === 3) controller.abort();
      }
    })();
    await expect(lauf).rejects.toThrow();
  });
});
