import { describe, expect, it } from "vitest";
import { chatKomplett } from "./chat";
import { FakeProvider } from "./fake";
import { mitProtokoll, type ProtokollEintrag, type ProtokollUhr } from "./protokoll";

function festeUhr(): ProtokollUhr {
  let tick = 0;
  return { jetzt: () => new Date("2026-08-23T18:00:00.000Z"), messe: () => (tick += 250) };
}

describe("mitProtokoll", () => {
  it("schreibt je Aufruf genau eine Erfolgszeile mit Tokens, Preis und Dauer", async () => {
    const eintraege: ProtokollEintrag[] = [];
    const provider = mitProtokoll(
      new FakeProvider({
        antwort: "Hallo!",
        verbrauch: { eingabe: 1_000_000, ausgabe: 100_000, cacheTreffer: 0 },
      }),
      "chat",
      async (e) => void eintraege.push(e),
      festeUhr(),
    );
    const ergebnis = await chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], {
      modell: "gpt-5.5-2026-04-23",
    });
    expect(ergebnis.text).toBe("Hallo!");
    expect(eintraege).toHaveLength(1);
    expect(eintraege[0]).toMatchObject({
      feature: "chat",
      provider: "openai",
      modell: "gpt-5.5-2026-04-23",
      erfolg: true,
      tokensEingabe: 1_000_000,
      tokensAusgabe: 100_000,
      tokensCache: 0,
      preisUsd: 2.25,
    });
    expect(eintraege[0].dauerMs).toBeGreaterThan(0);
    expect(eintraege[0].zeitpunkt.toISOString()).toBe("2026-08-23T18:00:00.000Z");
  });

  it("schreibt auch bei Konsument-break genau eine Zeile", async () => {
    const eintraege: ProtokollEintrag[] = [];
    const provider = mitProtokoll(
      new FakeProvider({
        antwort: "Hallo Welt",
        verbrauch: { eingabe: 3, ausgabe: 2, cacheTreffer: 0 },
      }),
      "chat",
      async (e) => void eintraege.push(e),
      festeUhr(),
    );
    for await (const e of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" })) {
      if (e.art === "delta") break; // typisches UI-Muster: Abbruch mitten im Stream
    }
    expect(eintraege).toHaveLength(1);
    expect(eintraege[0].erfolg).toBe(true);

    eintraege.length = 0;
    for await (const e of provider.chat([{ rolle: "user", inhalt: "Hi" }], {
      modell: "gpt-5.5-2026-04-23",
    })) {
      if (e.art === "fertig") break; // break genau beim fertig-Ereignis: Tokens/Preis müssen ankommen
    }
    expect(eintraege).toHaveLength(1);
    expect(eintraege[0]).toMatchObject({ tokensEingabe: 3, tokensAusgabe: 2 });
  });

  it("protokolliert Fehler als erfolg=false und wirft weiter", async () => {
    const eintraege: ProtokollEintrag[] = [];
    const kaputt = new FakeProvider({ antwort: "x" });
    kaputt.chat = async function* () {
      yield { art: "delta" as const, text: "x" };
      throw new Error("kaputt");
    };
    const provider = mitProtokoll(kaputt, "witz", async (e) => void eintraege.push(e), festeUhr());
    await expect(
      chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], { modell: "m" }),
    ).rejects.toThrow("kaputt");
    expect(eintraege).toHaveLength(1);
    expect(eintraege[0]).toMatchObject({
      feature: "witz",
      erfolg: false,
      preisUsd: null,
      tokensEingabe: null,
    });
  });

  it("lässt den Chat weiterlaufen, wenn die Senke wirft", async () => {
    const provider = mitProtokoll(
      new FakeProvider({ antwort: "ok", verbrauch: { eingabe: 1, ausgabe: 1, cacheTreffer: 0 } }),
      "chat",
      async () => {
        throw new Error("Senke kaputt");
      },
      festeUhr(),
    );
    const ergebnis = await chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], {
      modell: "m",
    });
    expect(ergebnis.text).toBe("ok");
  });

  it("setzt preisUsd=null für unbekannte Modelle, Tokens bleiben erhalten", async () => {
    const eintraege: ProtokollEintrag[] = [];
    const provider = mitProtokoll(
      new FakeProvider({ antwort: "ok", verbrauch: { eingabe: 5, ausgabe: 5, cacheTreffer: 0 } }),
      "chat",
      async (e) => void eintraege.push(e),
      festeUhr(),
    );
    await chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], {
      modell: "unbekanntes-modell",
    });
    expect(eintraege[0]).toMatchObject({ preisUsd: null, tokensEingabe: 5, tokensAusgabe: 5 });
  });
});
