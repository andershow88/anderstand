import { describe, expect, it } from "vitest";
import { GeminiBildProvider, OpenAiBildProvider, XaiBildProvider, xaiAspectRatio } from "./adapter";
import { bildPreisUsd } from "@/core/pricing/bildpreise";

const B64 = "QUJD";

describe("Bild-Adapter (3.1/3.2, Merkuly-Formate)", () => {
  it("OpenAI: JSON-Generierung mit validierten Werten, b64-Antwort", async () => {
    let anfrage: { url: string; body: Record<string, unknown> } | null = null;
    const provider = new OpenAiBildProvider(
      async (url, init) => {
        anfrage = { url, body: JSON.parse(String(init.body)) };
        return new Response(JSON.stringify({ data: [{ b64_json: B64 }] }));
      },
      async () => "sk",
    );
    const ergebnis = await provider.erzeugen({
      modell: "gpt-image-1",
      prompt: "Ein Leuchtturm",
      groesse: "kaputt" as never,
      qualitaet: "ultra" as never,
    });
    expect(ergebnis).toEqual({ base64: B64, mime: "image/png" });
    expect(anfrage!.url).toContain("/images/generations");
    expect(anfrage!.body).toMatchObject({
      model: "gpt-image-1",
      n: 1,
      size: "1024x1024",
      quality: "auto",
    });
  });

  it("OpenAI-Edit: multipart mit image[] und Maske", async () => {
    let form: FormData | null = null;
    const provider = new OpenAiBildProvider(
      async (_url, init) => {
        form = init.body as FormData;
        return new Response(JSON.stringify({ data: [{ b64_json: B64 }] }));
      },
      async () => "sk",
    );
    await provider.bearbeiten({
      modell: "gpt-image-1",
      prompt: "Himmel blau",
      groesse: "auto",
      qualitaet: "auto",
      bilder: [{ mime: "image/png", base64: B64 }],
      maske: { mime: "image/png", base64: B64 },
    });
    expect(form!.getAll("image[]")).toHaveLength(1);
    expect(form!.get("mask")).toBeInstanceOf(Blob);
  });

  it("xAI: aspect_ratio-Mapping, response_format b64_json, Edit als Data-URL ohne Maske", async () => {
    expect(xaiAspectRatio("1024x1024")).toBe("1:1");
    expect(xaiAspectRatio("1536x1024")).toBe("3:2");
    expect(xaiAspectRatio("1024x1536")).toBe("2:3");
    expect(xaiAspectRatio("auto")).toBeNull();

    let body: Record<string, unknown> = {};
    const provider = new XaiBildProvider(
      async (_url, init) => {
        body = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ data: [{ b64_json: B64 }] }));
      },
      async () => "xai",
    );
    await provider.bearbeiten({
      modell: "grok-imagine-image-2.0",
      prompt: "mehr Kontrast",
      groesse: "1536x1024",
      qualitaet: "high",
      bilder: [{ mime: "image/jpeg", base64: B64 }],
    });
    expect(body).toMatchObject({
      response_format: "b64_json",
      aspect_ratio: "3:2",
      quality: "high",
      image: { type: "image_url", url: `data:image/jpeg;base64,${B64}` },
    });
    expect(provider.masken).toBe(false);
  });

  it("Gemini: responseModalities IMAGE, liest inline_data zurück", async () => {
    let body: Record<string, unknown> = {};
    const provider = new GeminiBildProvider(
      async (_url, init) => {
        body = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ inline_data: { mime_type: "image/png", data: B64 } }] } },
            ],
          }),
        );
      },
      async () => "AIza",
    );
    const ergebnis = await provider.erzeugen({
      modell: "gemini-2.5-flash-image",
      prompt: "Prozessgrafik",
      groesse: "auto",
      qualitaet: "auto",
    });
    expect(ergebnis.base64).toBe(B64);
    expect(body.generationConfig).toEqual({ responseModalities: ["IMAGE"] });
  });
});

describe("Bildpreise (Merkuly)", () => {
  it("OpenAI-Matrix, xAI flat (+Eingabebilder), Gemini pauschal, unbekannt null", () => {
    expect(bildPreisUsd("openai", "gpt-image-1", "1024x1024", "high")).toBe(0.167);
    expect(bildPreisUsd("openai", "gpt-image-1", "auto", "auto")).toBe(0.042);
    expect(bildPreisUsd("openai", "dall-e-2", "1024x1024", "low")).toBeNull();
    expect(bildPreisUsd("xai", "grok-imagine-image-2.0", "auto", "auto")).toBe(0.04);
    expect(bildPreisUsd("xai", "grok-imagine-image-2.0", "auto", "auto", 1)).toBe(0.08);
    expect(bildPreisUsd("gemini", "gemini-2.5-flash-image", "auto", "auto")).toBe(0.039);
    expect(bildPreisUsd("azure-openai", "x", "auto", "auto")).toBeNull();
  });
});
