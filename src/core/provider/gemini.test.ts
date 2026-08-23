import { describe, expect, it } from "vitest";
import { ChatFehler, chatKomplett } from "./chat";
import { GeminiProvider } from "./gemini";

describe("GeminiProvider", () => {
  it("sendet das Merkuly-Request-Format und liefert Antwort + Verbrauch", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const provider = new GeminiProvider(
      async (url, init) => {
        anfrage = { url, init };
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Servus " }, { text: "aus Gemini" }] } }],
            usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 4 },
          }),
          { status: 200 },
        );
      },
      async () => "AIza-test",
    );

    const ergebnis = await chatKomplett(
      provider,
      [
        { rolle: "system", inhalt: "Du bist Bütti." },
        { rolle: "user", inhalt: "Hi" },
        { rolle: "assistant", inhalt: "Hallo!" },
        { rolle: "user", inhalt: "Wie geht's?" },
      ],
      { modell: "gemini-2.5-flash", maxTokens: 512 },
    );
    expect(ergebnis.text).toBe("Servus aus Gemini");
    expect(ergebnis.verbrauch).toEqual({ eingabe: 7, ausgabe: 4, cacheTreffer: 0 });
    expect(anfrage!.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    );
    const body = JSON.parse(String(anfrage!.init.body));
    expect(body.systemInstruction).toEqual({ parts: [{ text: "Du bist Bütti." }] });
    expect(body.contents.map((c: { role: string }) => c.role)).toEqual(["user", "model", "user"]);
    expect(body.generationConfig).toEqual({ maxOutputTokens: 512 });
    expect((anfrage!.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIza-test");
  });

  it("behandelt Geminis 400 bei ungültigem Key wie 401 und cancelt den Body", async () => {
    let gecancelt = false;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        gecancelt = true;
      },
    });
    const provider = new GeminiProvider(
      async () => new Response(body, { status: 400 }),
      async () => "AIza-x",
    );
    const lauf = chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], { modell: "m" });
    await expect(lauf).rejects.toSatisfy((fehler: unknown) => {
      expect(fehler).toBeInstanceOf(ChatFehler);
      expect((fehler as ChatFehler).message).toMatch(/ungültig/);
      expect((fehler as ChatFehler).status).toBe(400);
      return true;
    });
    expect(gecancelt).toBe(true);
  });

  it("liefert fertig mit verbrauch=null ohne usageMetadata und wirft ohne Key", async () => {
    const leer = new GeminiProvider(
      async () => new Response(JSON.stringify({ candidates: [] }), { status: 200 }),
      async () => "k",
    );
    const ergebnis = await chatKomplett(leer, [{ rolle: "user", inhalt: "Hi" }], { modell: "m" });
    expect(ergebnis).toEqual({ text: "", verbrauch: null });

    const ohneKey = new GeminiProvider(
      async () => new Response("{}"),
      async () => null,
    );
    await expect(
      chatKomplett(ohneKey, [{ rolle: "user", inhalt: "Hi" }], { modell: "m" }),
    ).rejects.toThrow(/kein API-Key/);
  });
});
