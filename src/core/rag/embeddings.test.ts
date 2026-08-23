import { describe, expect, it } from "vitest";
import { ChatFehler } from "../provider/chat";
import {
  AzureEmbeddings,
  GeminiEmbeddings,
  OpenAiEmbeddings,
  RETRY_DELAYS_MS,
  mitWiederholung,
} from "./embeddings";

describe("mitWiederholung", () => {
  it("wiederholt transiente Fehler mit dem Backoff der Referenz und gibt dann auf", async () => {
    const delays: number[] = [];
    let versuche = 0;
    const lauf = mitWiederholung(
      async () => {
        versuche += 1;
        throw new ChatFehler("Rate-Limit", 429);
      },
      undefined,
      async (ms) => {
        delays.push(ms);
      },
    );
    await expect(lauf).rejects.toThrow("Rate-Limit");
    expect(versuche).toBe(RETRY_DELAYS_MS.length);
    expect(delays).toEqual([2000, 5000, 10_000]);
  });

  it("bricht bei harten 4xx-Fehlern sofort ab", async () => {
    let versuche = 0;
    await expect(
      mitWiederholung(
        async () => {
          versuche += 1;
          throw new ChatFehler("ungültiger Key", 401);
        },
        undefined,
        async () => {},
      ),
    ).rejects.toThrow(/Key/);
    expect(versuche).toBe(1);
  });

  it("liefert das Ergebnis des ersten erfolgreichen Versuchs", async () => {
    let versuche = 0;
    const ergebnis = await mitWiederholung(
      async () => {
        versuche += 1;
        if (versuche < 3) throw new ChatFehler("Serverfehler", 503);
        return 42;
      },
      undefined,
      async () => {},
    );
    expect(ergebnis).toBe(42);
    expect(versuche).toBe(3);
  });
});

describe("OpenAiEmbeddings", () => {
  it("sendet model+input und liefert Vektor plus Tokens", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const provider = new OpenAiEmbeddings(
      async (url, init) => {
        anfrage = { url, init };
        return new Response(
          JSON.stringify({ data: [{ embedding: [0.1, 0.2] }], usage: { prompt_tokens: 7 } }),
          { status: 200 },
        );
      },
      async () => "sk-test",
    );
    const ergebnis = await provider.embed("Hallo", "text-embedding-3-small");
    expect(ergebnis).toEqual({ vektor: [0.1, 0.2], tokens: 7 });
    expect(anfrage!.url).toBe("https://api.openai.com/v1/embeddings");
    expect(JSON.parse(String(anfrage!.init.body))).toEqual({
      model: "text-embedding-3-small",
      input: "Hallo",
    });
    expect((anfrage!.init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
  });

  it("wirft ChatFehler mit Status bei HTTP-Fehlern und ohne Key", async () => {
    const provider = new OpenAiEmbeddings(
      async () => new Response("{}", { status: 429 }),
      async () => "sk",
    );
    await expect(provider.embed("Hi", "m")).rejects.toSatisfy((f: unknown) => {
      expect(f).toBeInstanceOf(ChatFehler);
      expect((f as ChatFehler).status).toBe(429);
      return true;
    });
    const ohneKey = new OpenAiEmbeddings(
      async () => new Response("{}"),
      async () => null,
    );
    await expect(ohneKey.embed("Hi", "m")).rejects.toThrow(/kein API-Key/);
  });
});

describe("AzureEmbeddings", () => {
  it("baut die Deployment-URL und sendet nur input im Body (Merkuly-Schema)", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const provider = new AzureEmbeddings(
      async (url, init) => {
        anfrage = { url, init };
        return new Response(JSON.stringify({ data: [{ embedding: [1] }] }), { status: 200 });
      },
      async () => "az-key",
      async () => ({ endpoint: "https://mein.openai.azure.com/", apiVersion: "2024-10-21" }),
    );
    await provider.embed("Hi", "text-embedding-3-small");
    expect(anfrage!.url).toBe(
      "https://mein.openai.azure.com/openai/deployments/text-embedding-3-small/embeddings?api-version=2024-10-21",
    );
    expect(JSON.parse(String(anfrage!.init.body))).toEqual({ input: "Hi" });
    expect((anfrage!.init.headers as Record<string, string>)["api-key"]).toBe("az-key");
  });

  it("verlangt einen Endpoint", async () => {
    const provider = new AzureEmbeddings(
      async () => new Response("{}"),
      async () => "az-key",
      async () => ({ endpoint: null, apiVersion: "2024-10-21" }),
    );
    await expect(provider.embed("Hi", "m")).rejects.toThrow(/Endpoint/);
  });
});

describe("GeminiEmbeddings", () => {
  it("nutzt embedContent und liest embedding.values", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const provider = new GeminiEmbeddings(
      async (url, init) => {
        anfrage = { url, init };
        return new Response(JSON.stringify({ embedding: { values: [0.5, 0.6] } }), {
          status: 200,
        });
      },
      async () => "AIza",
    );
    const ergebnis = await provider.embed("Hi", "gemini-embedding-001");
    expect(ergebnis).toEqual({ vektor: [0.5, 0.6], tokens: null });
    expect(anfrage!.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent",
    );
    expect(JSON.parse(String(anfrage!.init.body))).toEqual({
      content: { parts: [{ text: "Hi" }] },
    });
    expect((anfrage!.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIza");
  });

  it("wirft bei leerem Vektor", async () => {
    const provider = new GeminiEmbeddings(
      async () => new Response(JSON.stringify({ embedding: { values: [] } }), { status: 200 }),
      async () => "AIza",
    );
    await expect(provider.embed("Hi", "m")).rejects.toThrow(/keinen Embedding-Vektor/);
  });
});
