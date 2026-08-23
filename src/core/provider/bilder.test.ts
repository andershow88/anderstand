import { describe, expect, it } from "vitest";
import { chatKomplett } from "./chat";
import { GeminiProvider } from "./gemini";
import { OpenAiProvider } from "./openai";

const enc = new TextEncoder();
const sse = (zeilen: string[]) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(zeilen.map((z) => `data: ${z}\n\n`).join("")));
        c.close();
      },
    }),
    { status: 200 },
  );

describe("Bild-Anhänge in den Adaptern (1.5)", () => {
  it("OpenAI: content wird zum Array mit image_url-Data-URL", async () => {
    let body: Record<string, unknown> = {};
    const provider = new OpenAiProvider(
      async (_url, init) => {
        body = JSON.parse(String(init.body));
        return sse(["[DONE]"]);
      },
      async () => "sk",
    );
    await chatKomplett(
      provider,
      [{ rolle: "user", inhalt: "Was ist das?", bilder: [{ mime: "image/png", base64: "QUJD" }] }],
      { modell: "m" },
    );
    const messages = body.messages as {
      content: string | { type: string; image_url?: { url: string } }[];
    }[];
    expect(Array.isArray(messages[0].content)).toBe(true);
    const teile = messages[0].content as { type: string; image_url?: { url: string } }[];
    expect(teile[0]).toEqual({ type: "text", text: "Was ist das?" });
    expect(teile[1].image_url?.url).toBe("data:image/png;base64,QUJD");
  });

  it("Gemini: Bilder als inline_data-Parts", async () => {
    let body: Record<string, unknown> = {};
    const provider = new GeminiProvider(
      async (_url, init) => {
        body = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }),
          { status: 200 },
        );
      },
      async () => "k",
    );
    await chatKomplett(
      provider,
      [{ rolle: "user", inhalt: "Bild?", bilder: [{ mime: "image/jpeg", base64: "WFla" }] }],
      { modell: "m" },
    );
    const contents = body.contents as { parts: Record<string, unknown>[] }[];
    expect(contents[0].parts[1]).toEqual({
      inline_data: { mime_type: "image/jpeg", data: "WFla" },
    });
  });

  it("ohne Bilder bleibt content ein String (OpenAI)", async () => {
    let body: Record<string, unknown> = {};
    const provider = new OpenAiProvider(
      async (_url, init) => {
        body = JSON.parse(String(init.body));
        return sse(["[DONE]"]);
      },
      async () => "sk",
    );
    await chatKomplett(provider, [{ rolle: "user", inhalt: "Nur Text" }], { modell: "m" });
    expect((body.messages as { content: unknown }[])[0].content).toBe("Nur Text");
  });
});
