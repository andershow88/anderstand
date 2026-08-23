import { describe, expect, it } from "vitest";
import { AzureSpeechTts, ElevenLabsTts, FishAudioTts } from "./tts";

const MP3 = new Uint8Array([0xff, 0xfb, 0x90]);

describe("AzureSpeechTts", () => {
  it("sendet SSML mit escaptem Text an die Regions-URL", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const tts = new AzureSpeechTts(
      async (url, init) => {
        anfrage = { url, init };
        return new Response(MP3 as unknown as BodyInit, { status: 200 });
      },
      async () => "az-key",
      async () => " Germany West Central ",
    );
    const audio = await tts.sprich("Hallo <Welt> & Co", "de-DE-KatjaNeural");
    expect(audio.mime).toBe("audio/mpeg");
    expect(anfrage!.url).toBe(
      "https://germanywestcentral.tts.speech.microsoft.com/cognitiveservices/v1",
    );
    const kopf = anfrage!.init.headers as Record<string, string>;
    expect(kopf["Ocp-Apim-Subscription-Key"]).toBe("az-key");
    expect(kopf["X-Microsoft-OutputFormat"]).toBe("audio-24khz-96kbitrate-mono-mp3");
    expect(String(anfrage!.init.body)).toContain("Hallo &lt;Welt&gt; &amp; Co");
    expect(String(anfrage!.init.body)).toContain("<voice name='de-DE-KatjaNeural'>");
  });

  it("verlangt Region und Key mit deutscher Meldung", async () => {
    const ohneRegion = new AzureSpeechTts(
      async () => new Response("{}"),
      async () => "k",
      async () => null,
    );
    await expect(ohneRegion.sprich("Hi", "v")).rejects.toThrow(/Region/);
    const ohneKey = new AzureSpeechTts(
      async () => new Response("{}"),
      async () => null,
      async () => "westeurope",
    );
    await expect(ohneKey.sprich("Hi", "v")).rejects.toThrow(/kein API-Key/);
  });
});

describe("ElevenLabsTts", () => {
  it("nutzt den Stream-Endpunkt mit multilingual v2 und xi-api-key", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const tts = new ElevenLabsTts(
      async (url, init) => {
        anfrage = { url, init };
        return new Response(MP3 as unknown as BodyInit, { status: 200 });
      },
      async () => "xi-key",
    );
    await tts.sprich("Hallo", "voice123");
    expect(anfrage!.url).toBe(
      "https://api.elevenlabs.io/v1/text-to-speech/voice123/stream?output_format=mp3_44100_128",
    );
    expect(JSON.parse(String(anfrage!.init.body))).toEqual({
      text: "Hallo",
      model_id: "eleven_multilingual_v2",
    });
    expect((anfrage!.init.headers as Record<string, string>)["xi-api-key"]).toBe("xi-key");
  });

  it("klont per Multipart und wertet 404 beim Löschen als Erfolg", async () => {
    const aufrufe: { url: string; method?: string }[] = [];
    const tts = new ElevenLabsTts(
      async (url, init) => {
        aufrufe.push({ url, method: init.method });
        if (init.method === "POST") {
          expect(init.body).toBeInstanceOf(FormData);
          const form = init.body as FormData;
          expect(form.get("name")).toBe("Meine Stimme");
          return new Response(JSON.stringify({ voice_id: "neu42" }), { status: 200 });
        }
        return new Response("{}", { status: 404 });
      },
      async () => "xi",
    );
    const id = await tts.klonen("Meine Stimme", {
      name: "probe.mp3",
      mime: "audio/mpeg",
      bytes: MP3,
    });
    expect(id).toBe("neu42");
    await expect(tts.loeschen("neu42")).resolves.toBeUndefined();
    expect(aufrufe[1].method).toBe("DELETE");
  });
});

describe("FishAudioTts", () => {
  it("sendet model-Header s1 und reference_id im Body", async () => {
    let anfrage: { url: string; init: RequestInit } | null = null;
    const tts = new FishAudioTts(
      async (url, init) => {
        anfrage = { url, init };
        return new Response(MP3 as unknown as BodyInit, { status: 200 });
      },
      async () => "fa-key",
    );
    await tts.sprich("Hallo", "modell7");
    expect(anfrage!.url).toBe("https://api.fish.audio/v1/tts");
    const kopf = anfrage!.init.headers as Record<string, string>;
    expect(kopf.Authorization).toBe("Bearer fa-key");
    expect(kopf.model).toBe("s1");
    expect(JSON.parse(String(anfrage!.init.body))).toMatchObject({
      text: "Hallo",
      reference_id: "modell7",
      format: "mp3",
    });
  });

  it("klont per Multipart (type/title/train_mode/visibility) und liest _id", async () => {
    const tts = new FishAudioTts(
      async (_url, init) => {
        const form = init.body as FormData;
        expect(form.get("type")).toBe("tts");
        expect(form.get("train_mode")).toBe("fast");
        expect(form.get("visibility")).toBe("private");
        return new Response(JSON.stringify({ _id: "abc" }), { status: 200 });
      },
      async () => "fa",
    );
    expect(await tts.klonen("Stimme", { name: "s.wav", mime: "audio/wav", bytes: MP3 })).toBe(
      "abc",
    );
  });

  it("übersetzt 401 in eine Key-Meldung", async () => {
    const tts = new FishAudioTts(
      async () => new Response(JSON.stringify({ message: "bad" }), { status: 401 }),
      async () => "falsch",
    );
    await expect(tts.sprich("Hi", "m")).rejects.toThrow(/ungültig/);
  });
});
