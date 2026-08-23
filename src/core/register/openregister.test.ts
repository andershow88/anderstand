import { describe, expect, it } from "vitest";
import { ChatFehler } from "../provider/chat";
import { OpenRegisterClient, centZuEur } from "./openregister";

function client(antwort: () => Response, aufrufe?: { url: string }[]) {
  return new OpenRegisterClient(
    async (url) => {
      aufrufe?.push({ url });
      return antwort();
    },
    async () => "reg-key",
  );
}

describe("OpenRegisterClient", () => {
  it("sucht mit escaptem Begriff und verlangt mindestens 3 Zeichen", async () => {
    const aufrufe: { url: string }[] = [];
    const c = client(
      () =>
        new Response(
          JSON.stringify({ results: [{ company_id: "DE-HRB-F1103-1", name: "Test GmbH" }] }),
        ),
      aufrufe,
    );
    const treffer = await c.suche("Test & Co");
    expect(treffer[0].name).toBe("Test GmbH");
    expect(aufrufe[0].url).toBe(
      "https://api.openregister.de/v1/autocomplete/company?query=Test%20%26%20Co",
    );
    await expect(c.suche("ab")).rejects.toThrow(/3 Zeichen/);
  });

  it("validiert Firmen-Ids, bevor sie in den Pfad gelangen", async () => {
    const c = client(() => new Response("{}"));
    await expect(c.details("../../etc")).rejects.toThrow(/Ungültige Firmen-Id/);
    await expect(c.gesellschafter("DE HRB 123")).rejects.toThrow(/Ungültige Firmen-Id/);
  });

  it("hängt best_available an Gesellschafter und realtime an Echtzeit-Details", async () => {
    const aufrufe: { url: string }[] = [];
    const c = client(() => new Response(JSON.stringify({ owners: [] })), aufrufe);
    await c.gesellschafter("DE-HRB-F1103-267645");
    await c.details("DE-HRB-F1103-267645", true);
    expect(aufrufe[0].url).toContain("/owners?best_available=true");
    expect(aufrufe[1].url).toContain("?realtime=true");
  });

  it("übersetzt Statuscodes in deutsche Meldungen (402 = Credits leer)", async () => {
    const c402 = client(() => new Response("{}", { status: 402 }));
    await expect(c402.credits()).rejects.toSatisfy((f: unknown) => {
      expect(f).toBeInstanceOf(ChatFehler);
      expect((f as ChatFehler).message).toMatch(/Credit-Kontingent/);
      return true;
    });
    const c401 = client(() => new Response("{}", { status: 401 }));
    await expect(c401.credits()).rejects.toThrow(/ungültig/);
    const ohneKey = new OpenRegisterClient(
      async () => new Response("{}"),
      async () => null,
    );
    await expect(ohneKey.credits()).rejects.toThrow(/kein API-Key/);
  });
});

describe("centZuEur", () => {
  it("rechnet Cent-Kennzahlen in EUR um", () => {
    expect(centZuEur(1234500)).toContain("12.345");
    expect(centZuEur(undefined)).toBe("–");
  });
});
