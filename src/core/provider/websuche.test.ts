import { describe, expect, it } from "vitest";
import { OpenAiWebsucheProvider, extrahiereAntwort } from "./websuche";

describe("extrahiereAntwort", () => {
  it("liest Text nur aus message-Items und dedupliziert Quellen per URL", () => {
    const { text, quellen } = extrahiereAntwort({
      output: [
        { type: "reasoning", content: [{ type: "output_text", text: "GEHEIM" }] },
        { type: "web_search_call" },
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: "München ist schön.",
              annotations: [
                { type: "url_citation", url: "https://a.de/x", title: "A" },
                { type: "url_citation", url: "HTTPS://A.DE/X", title: "A nochmal" },
                { type: "url_citation", url: "https://b.de", title: "  " },
              ],
            },
          ],
        },
      ],
    });
    expect(text).toBe("München ist schön.");
    expect(quellen).toEqual([
      { titel: "A", url: "https://a.de/x" },
      { titel: "https://b.de", url: "https://b.de" },
    ]);
  });

  it("bevorzugt output_text auf oberster Ebene", () => {
    expect(extrahiereAntwort({ output_text: "Direkt" }).text).toBe("Direkt");
  });
});

describe("OpenAiWebsucheProvider", () => {
  it("sendet das web_search-Tool und liefert Quellen im fertig-Ereignis", async () => {
    let body: Record<string, unknown> = {};
    const provider = new OpenAiWebsucheProvider(
      async (_url, init) => {
        body = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            output: [
              {
                type: "message",
                content: [
                  {
                    type: "output_text",
                    text: "Antwort",
                    annotations: [{ type: "url_citation", url: "https://q.de", title: "Q" }],
                  },
                ],
              },
            ],
            usage: { input_tokens: 5, output_tokens: 9 },
          }),
          { status: 200 },
        );
      },
      async () => "sk",
    );
    const ereignisse = [];
    for await (const e of provider.chat(
      [
        { rolle: "user", inhalt: "Hi" },
        { rolle: "assistant", inhalt: "Hallo" },
        { rolle: "user", inhalt: "Was gibt's Neues?" },
      ],
      { modell: "gpt-5.5-2026-04-23" },
    )) {
      ereignisse.push(e);
    }
    expect(body.tools).toEqual([{ type: "web_search" }]);
    const input = body.input as { role: string; content: { type: string }[] }[];
    expect(input[1].content[0].type).toBe("output_text");
    expect(input[2].content[0].type).toBe("input_text");
    expect(ereignisse.at(-1)).toMatchObject({
      art: "fertig",
      verbrauch: { eingabe: 5, ausgabe: 9, cacheTreffer: 0 },
      quellen: [{ titel: "Q", url: "https://q.de" }],
    });
  });

  it("verweigert Websuche mit Bild-Anhängen (Merkuly-Regel)", async () => {
    const provider = new OpenAiWebsucheProvider(
      async () => new Response("{}"),
      async () => "sk",
    );
    const lauf = (async () => {
      for await (const _ of provider.chat(
        [{ rolle: "user", inhalt: "x", bilder: [{ mime: "image/png", base64: "QQ==" }] }],
        { modell: "m" },
      ))
        void _;
    })();
    await expect(lauf).rejects.toThrow(/nicht kombinieren/);
  });
});
