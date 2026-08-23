import { describe, expect, it } from "vitest";
import { ChatFehler } from "./chat";
import { OpenAiProvider, OPENAI_CHAT_URL, fehlerMeldung } from "./openai";

const enc = new TextEncoder();

/** SSE-Antwort im OpenAI-Format als ReadableStream, in bewusst schrägen Chunk-Grenzen. */
function sseAntwort(zeilen: string[], chunkGroesse = 7): Response {
  const bytes = enc.encode(zeilen.map((z) => `data: ${z}\n\n`).join(""));
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunkGroesse) {
        controller.enqueue(bytes.slice(i, i + chunkGroesse));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
}

function delta(text: string): string {
  return JSON.stringify({ choices: [{ delta: { content: text } }] });
}

describe("OpenAiProvider.chat", () => {
  it("streamt Deltas, meldet den Verbrauch und sendet den erwarteten Request", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const provider = new OpenAiProvider(
      async (url, init) => {
        anfrage = { url, init };
        return sseAntwort([
          JSON.stringify({ choices: [{ delta: { role: "assistant", content: "" } }] }),
          delta("Hal"),
          delta("lo Bütti"),
          JSON.stringify({
            choices: [],
            usage: {
              prompt_tokens: 12,
              completion_tokens: 3,
              prompt_tokens_details: { cached_tokens: 4 },
            },
          }),
          "[DONE]",
        ]);
      },
      async () => "sk-test",
    );

    const stuecke: string[] = [];
    let verbrauch = null;
    for await (const e of provider.chat([{ rolle: "user", inhalt: "Hi" }], {
      modell: "gpt-test",
      temperature: 0.7,
      maxTokens: 100,
    })) {
      if (e.art === "delta") stuecke.push(e.text);
      else verbrauch = e.verbrauch;
    }

    expect(stuecke.join("")).toBe("Hallo Bütti");
    expect(verbrauch).toEqual({ eingabe: 12, ausgabe: 3, cacheTreffer: 4 });
    expect(anfrage!.url).toBe(OPENAI_CHAT_URL);
    const body = JSON.parse(String(anfrage!.init.body));
    expect(body).toMatchObject({
      model: "gpt-test",
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0.7,
      max_completion_tokens: 100,
      messages: [{ role: "user", content: "Hi" }],
    });
    expect((anfrage!.init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
  });

  it("wirft ohne hinterlegten Key eine verständliche Meldung", async () => {
    const provider = new OpenAiProvider(
      async () => sseAntwort([]),
      async () => null,
    );
    await expect(async () => {
      for await (const _ of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" }))
        void _;
    }).rejects.toThrow(/kein API-Key/);
  });

  it("übersetzt HTTP-Fehler ohne Body-Details ins Deutsche", async () => {
    const provider = new OpenAiProvider(
      async () =>
        new Response('{"error":{"message":"Incorrect API key: sk-geheim"}}', { status: 401 }),
      async () => "sk-x",
    );
    const lauf = (async () => {
      for await (const _ of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" }))
        void _;
    })();
    await expect(lauf).rejects.toSatisfy((fehler: unknown) => {
      expect(fehler).toBeInstanceOf(ChatFehler);
      const f = fehler as ChatFehler;
      expect(f.status).toBe(401);
      expect(f.message).not.toContain("sk-geheim");
      return true;
    });
    expect(fehlerMeldung(429)).toContain("Rate-Limit");
    expect(fehlerMeldung(503)).toContain("Serverfehler");
  });

  it("cancelt den Body bei HTTP-Fehlerstatus (Rust-Ressourcen-Freigabe)", async () => {
    let gecancelt = false;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('{"error":{"message":"nein"}}'));
      },
      cancel() {
        gecancelt = true;
      },
    });
    const provider = new OpenAiProvider(
      async () => new Response(body, { status: 429 }),
      async () => "sk-x",
    );
    const lauf = (async () => {
      for await (const _ of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" }))
        void _;
    })();
    await expect(lauf).rejects.toThrow(/Rate-Limit/);
    expect(gecancelt).toBe(true);
  });

  it("übersetzt einen Transportfehler mitten im Strom in einen ChatFehler", async () => {
    let pullAnzahl = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(c) {
        pullAnzahl += 1;
        if (pullAnzahl === 1) c.enqueue(enc.encode(`data: ${delta("Hal")}\n\n`));
        // Plugin-Verhalten: Stream wird mit nacktem String ge-errort
        else c.error("Request cancelled");
      },
    });
    const provider = new OpenAiProvider(
      async () => new Response(body, { status: 200 }),
      async () => "sk-x",
    );
    const stuecke: string[] = [];
    const lauf = (async () => {
      for await (const e of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" })) {
        if (e.art === "delta") stuecke.push(e.text);
      }
    })();
    await expect(lauf).rejects.toSatisfy((fehler: unknown) => {
      expect(fehler).toBeInstanceOf(ChatFehler);
      expect((fehler as ChatFehler).message).toMatch(/unterbrochen/);
      return true;
    });
    expect(stuecke).toEqual(["Hal"]);
  });

  it("wirft bei Signal-Abbruch mitten im Strom einen AbortError", async () => {
    const controller = new AbortController();
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(`data: ${delta("Hal")}\n\n`));
        // danach kein close: der Abbruch beendet den Strom
      },
    });
    const provider = new OpenAiProvider(
      async (_url, init) =>
        new Response(
          new ReadableStream<Uint8Array>({
            async start(c) {
              c.enqueue(enc.encode(`data: ${delta("Hal")}\n\n`));
              init.signal?.addEventListener("abort", () => c.error("Request cancelled"));
            },
          }),
          { status: 200 },
        ),
      async () => "sk-x",
    );
    void body;
    const lauf = (async () => {
      for await (const e of provider.chat([{ rolle: "user", inhalt: "Hi" }], {
        modell: "m",
        signal: controller.signal,
      })) {
        if (e.art === "delta") controller.abort();
      }
    })();
    await expect(lauf).rejects.toSatisfy((fehler: unknown) => {
      expect(fehler).toBeInstanceOf(DOMException);
      expect((fehler as DOMException).name).toBe("AbortError");
      return true;
    });
  });

  it("cancelt den Reader, wenn der Konsument die Schleife abbricht", async () => {
    let gecancelt = false;
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(`data: ${delta("eins")}\n\n`));
        c.enqueue(enc.encode(`data: ${delta("zwei")}\n\n`));
      },
      cancel() {
        gecancelt = true;
      },
    });
    const provider = new OpenAiProvider(
      async () => new Response(body, { status: 200 }),
      async () => "sk-x",
    );
    for await (const e of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" })) {
      if (e.art === "delta") break;
    }
    expect(gecancelt).toBe(true);
  });

  it("wertet HTTP 200 ohne SSE-Events als Fehler (JSON-Body statt Stream)", async () => {
    const provider = new OpenAiProvider(
      async () => new Response('{"error":{"message":"kein Stream"}}', { status: 200 }),
      async () => "sk-x",
    );
    const lauf = (async () => {
      for await (const _ of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" }))
        void _;
    })();
    await expect(lauf).rejects.toThrow(/keinen Antwortstrom/);
  });

  it("meldet einen Fehler-Chunk mitten im Strom als ChatFehler", async () => {
    const provider = new OpenAiProvider(
      async () => sseAntwort([delta("ok"), JSON.stringify({ error: { message: "kaputt" } })]),
      async () => "sk-x",
    );
    const lauf = (async () => {
      for await (const _ of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" }))
        void _;
    })();
    await expect(lauf).rejects.toThrow(/Strom mit einem Fehler/);
  });

  it("nutzt ohne maxTokens das Merkuly-Default-Budget und sendet keine temperature", async () => {
    let body: Record<string, unknown> = {};
    const provider = new OpenAiProvider(
      async (_url, init) => {
        body = JSON.parse(String(init.body));
        return sseAntwort(["[DONE]"]);
      },
      async () => "sk-x",
    );
    for await (const _ of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" })) void _;
    expect(body.max_completion_tokens).toBe(16000);
    expect("temperature" in body).toBe(false);
  });

  it("bricht bei einem event:error-Event mit ChatFehler ab", async () => {
    const bytes = enc.encode('event: error\ndata: {"message":"kaputt"}\n\n');
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes);
        c.close();
      },
    });
    const provider = new OpenAiProvider(
      async () => new Response(stream, { status: 200 }),
      async () => "sk-x",
    );
    const lauf = (async () => {
      for await (const _ of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" }))
        void _;
    })();
    await expect(lauf).rejects.toThrow(/Strom mit einem Fehler/);
  });

  it("liefert fertig mit verbrauch=null, wenn der Server keine usage schickt", async () => {
    const provider = new OpenAiProvider(
      async () => sseAntwort([delta("x"), "[DONE]"]),
      async () => "sk-x",
    );
    const events = [];
    for await (const e of provider.chat([{ rolle: "user", inhalt: "Hi" }], { modell: "m" })) {
      events.push(e);
    }
    expect(events.at(-1)).toEqual({ art: "fertig", verbrauch: null });
  });
});
