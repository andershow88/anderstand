import { describe, expect, it } from "vitest";
import { chatKomplett } from "./chat";
import { OpenAiProvider } from "./openai";

const enc = new TextEncoder();
function sse(zeilen: string[]): Response {
  const bytes = enc.encode(zeilen.map((z) => `data: ${z}\n\n`).join(""));
  return new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes);
        c.close();
      },
    }),
    { status: 200 },
  );
}

describe("OpenAI-kompatible Varianten (1.4)", () => {
  it("xAI: eigene URL und Bearer-Auth, id=xai", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const provider = new OpenAiProvider(
      async (url, init) => {
        anfrage = { url, init };
        return sse([JSON.stringify({ choices: [{ delta: { content: "Grok!" } }] }), "[DONE]"]);
      },
      async () => "xai-key",
      "https://api.x.ai/v1/chat/completions",
      { id: "xai", anbieterName: "xAI" },
    );
    expect(provider.id).toBe("xai");
    const ergebnis = await chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], {
      modell: "grok-4",
    });
    expect(ergebnis.text).toBe("Grok!");
    expect(anfrage!.url).toBe("https://api.x.ai/v1/chat/completions");
    expect((anfrage!.init.headers as Record<string, string>).Authorization).toBe("Bearer xai-key");
  });

  it("Azure: api-key-Header und Deployment-URL aus urlFuerModell", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const provider = new OpenAiProvider(
      async (url, init) => {
        anfrage = { url, init };
        return sse(
          ["[DONE]", ""]
            .slice(0, 1)
            .concat([JSON.stringify({ choices: [] })])
            .reverse(),
        );
      },
      async () => "azure-key",
      undefined,
      {
        id: "azure-openai",
        anbieterName: "Azure OpenAI",
        headerFuerKey: (key) => ({ "api-key": key }),
        urlFuerModell: async (modell) =>
          `https://mein-endpunkt.openai.azure.com/openai/deployments/${encodeURIComponent(modell)}/chat/completions?api-version=2024-10-21`,
      },
    );
    await chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], { modell: "gpt-5.4" });
    expect(anfrage!.url).toBe(
      "https://mein-endpunkt.openai.azure.com/openai/deployments/gpt-5.4/chat/completions?api-version=2024-10-21",
    );
    const headers = anfrage!.init.headers as Record<string, string>;
    expect(headers["api-key"]).toBe("azure-key");
    expect(headers.Authorization).toBeUndefined();
  });

  it("Fehlermeldungen tragen den Anbieternamen", async () => {
    const provider = new OpenAiProvider(
      async () => new Response("{}", { status: 401 }),
      async () => "k",
      "https://api.x.ai/v1/chat/completions",
      { id: "xai", anbieterName: "xAI" },
    );
    await expect(
      chatKomplett(provider, [{ rolle: "user", inhalt: "Hi" }], { modell: "m" }),
    ).rejects.toThrow(/xAI-Key/);
  });
});
