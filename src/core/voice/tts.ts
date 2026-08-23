// TTS-Adapter (6.1/6.3) nach Merkulys Voice-Providern: Azure Speech (SSML),
// ElevenLabs (stream, multilingual v2), fish.audio (Header model: s1).
// sprich() liefert MP3-Bytes; klonen()/loeschen()/testen() für das Voicestudio.
import { ChatFehler } from "../provider/chat";
import type { FetchFn, KeyQuelle } from "../provider/openai";

export interface VoiceAudio {
  bytes: Uint8Array;
  mime: string;
}

export interface VoiceProvider {
  readonly id: string;
  readonly kannKlonen: boolean;
  sprich(text: string, externeVoiceId: string, signal?: AbortSignal): Promise<VoiceAudio>;
  klonen?(name: string, datei: { name: string; mime: string; bytes: Uint8Array }): Promise<string>;
  loeschen?(externeVoiceId: string): Promise<void>;
  testen(): Promise<void>;
}

function xmlEscapen(wert: string): string {
  return wert
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function fehlerAus(antwort: Response, anbieter: string): Promise<never> {
  let detail = "";
  try {
    const daten = (await antwort.json()) as {
      detail?: { message?: string } | string;
      message?: string;
      error?: { message?: string };
    };
    detail =
      (typeof daten.detail === "string" ? daten.detail : daten.detail?.message) ??
      daten.message ??
      daten.error?.message ??
      "";
  } catch {
    await antwort.body?.cancel().catch(() => {});
  }
  if (antwort.status === 401 || antwort.status === 403) {
    throw new ChatFehler(
      `Der API-Key für ${anbieter} ist ungültig (Einstellungen → Anbieter & Keys).`,
      antwort.status,
    );
  }
  throw new ChatFehler(
    detail
      ? `${anbieter}: HTTP ${antwort.status} – ${detail.slice(0, 300)}`
      : `${anbieter}: HTTP ${antwort.status}.`,
    antwort.status,
  );
}

function keyPflicht(key: string | null, anbieter: string): string {
  if (!key) {
    throw new ChatFehler(
      `Für ${anbieter} ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).`,
    );
  }
  return key.trim();
}

export class AzureSpeechTts implements VoiceProvider {
  readonly id = "azure-speech";
  readonly kannKlonen = false;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly regionQuelle: () => Promise<string | null>,
  ) {}

  private async region(): Promise<string> {
    const roh = await this.regionQuelle();
    const region = roh?.trim().toLowerCase().replaceAll(" ", "") ?? "";
    if (!region) {
      throw new ChatFehler(
        "Für Azure Speech fehlt die Region (Einstellungen → Anbieter & Keys → Azure Speech).",
      );
    }
    return region;
  }

  async sprich(text: string, externeVoiceId: string, signal?: AbortSignal): Promise<VoiceAudio> {
    const key = keyPflicht(await this.keyQuelle(), "Azure Speech");
    const region = await this.region();
    const ssml =
      `<speak version='1.0' xml:lang='de-DE'><voice name='${xmlEscapen(externeVoiceId)}'>` +
      `${xmlEscapen(text)}</voice></speak>`;
    const antwort = await this.fetchFn(
      `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": key,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
          "User-Agent": "Anderstand",
        },
        body: ssml,
        signal,
      },
    );
    if (!antwort.ok) await fehlerAus(antwort, "Azure Speech");
    return { bytes: new Uint8Array(await antwort.arrayBuffer()), mime: "audio/mpeg" };
  }

  async testen(): Promise<void> {
    const key = keyPflicht(await this.keyQuelle(), "Azure Speech");
    const region = await this.region();
    const antwort = await this.fetchFn(
      `https://${region}.tts.speech.microsoft.com/cognitiveservices/voices/list`,
      { method: "GET", headers: { "Ocp-Apim-Subscription-Key": key } },
    );
    if (!antwort.ok) await fehlerAus(antwort, "Azure Speech");
    await antwort.body?.cancel().catch(() => {});
  }
}

export const ELEVENLABS_BASIS_URL = "https://api.elevenlabs.io";

export class ElevenLabsTts implements VoiceProvider {
  readonly id = "elevenlabs";
  readonly kannKlonen = true;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl: string = ELEVENLABS_BASIS_URL,
  ) {}

  async sprich(text: string, externeVoiceId: string, signal?: AbortSignal): Promise<VoiceAudio> {
    const key = keyPflicht(await this.keyQuelle(), "ElevenLabs");
    const antwort = await this.fetchFn(
      `${this.basisUrl}/v1/text-to-speech/${encodeURIComponent(externeVoiceId)}/stream?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: { "xi-api-key": key, "Content-Type": "application/json" },
        body: JSON.stringify({ text, model_id: "eleven_multilingual_v2" }),
        signal,
      },
    );
    if (!antwort.ok) await fehlerAus(antwort, "ElevenLabs");
    return { bytes: new Uint8Array(await antwort.arrayBuffer()), mime: "audio/mpeg" };
  }

  async klonen(
    name: string,
    datei: { name: string; mime: string; bytes: Uint8Array },
  ): Promise<string> {
    const key = keyPflicht(await this.keyQuelle(), "ElevenLabs");
    const form = new FormData();
    form.append("name", name);
    form.append("files", new Blob([datei.bytes as BlobPart], { type: datei.mime }), datei.name);
    const antwort = await this.fetchFn(`${this.basisUrl}/v1/voices/add`, {
      method: "POST",
      headers: { "xi-api-key": key },
      body: form,
    });
    if (!antwort.ok) await fehlerAus(antwort, "ElevenLabs");
    const daten = (await antwort.json()) as { voice_id?: string };
    if (!daten.voice_id) throw new ChatFehler("ElevenLabs hat keine Voice-Id geliefert.");
    return daten.voice_id;
  }

  async loeschen(externeVoiceId: string): Promise<void> {
    const key = keyPflicht(await this.keyQuelle(), "ElevenLabs");
    const antwort = await this.fetchFn(
      `${this.basisUrl}/v1/voices/${encodeURIComponent(externeVoiceId)}`,
      { method: "DELETE", headers: { "xi-api-key": key } },
    );
    // 404 = schon weg, gilt als Erfolg (Merkuly-Verhalten)
    if (!antwort.ok && antwort.status !== 404) await fehlerAus(antwort, "ElevenLabs");
    await antwort.body?.cancel().catch(() => {});
  }

  async testen(): Promise<void> {
    const key = keyPflicht(await this.keyQuelle(), "ElevenLabs");
    const antwort = await this.fetchFn(`${this.basisUrl}/v2/voices?page_size=1`, {
      method: "GET",
      headers: { "xi-api-key": key },
    });
    if (!antwort.ok) await fehlerAus(antwort, "ElevenLabs");
    await antwort.body?.cancel().catch(() => {});
  }
}

export const FISHAUDIO_BASIS_URL = "https://api.fish.audio";

export class FishAudioTts implements VoiceProvider {
  readonly id = "fishaudio";
  readonly kannKlonen = true;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl: string = FISHAUDIO_BASIS_URL,
  ) {}

  async sprich(text: string, externeVoiceId: string, signal?: AbortSignal): Promise<VoiceAudio> {
    const key = keyPflicht(await this.keyQuelle(), "fish.audio");
    const antwort = await this.fetchFn(`${this.basisUrl}/v1/tts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        // Modellwahl läuft bei fish.audio über einen eigenen HTTP-Header
        model: "s1",
      },
      body: JSON.stringify({
        text,
        reference_id: externeVoiceId,
        format: "mp3",
        latency: "balanced",
      }),
      signal,
    });
    if (!antwort.ok) await fehlerAus(antwort, "fish.audio");
    return { bytes: new Uint8Array(await antwort.arrayBuffer()), mime: "audio/mpeg" };
  }

  async klonen(
    name: string,
    datei: { name: string; mime: string; bytes: Uint8Array },
  ): Promise<string> {
    const key = keyPflicht(await this.keyQuelle(), "fish.audio");
    const form = new FormData();
    form.append("type", "tts");
    form.append("title", name);
    form.append("train_mode", "fast");
    form.append("visibility", "private");
    form.append("voices", new Blob([datei.bytes as BlobPart], { type: datei.mime }), datei.name);
    const antwort = await this.fetchFn(`${this.basisUrl}/model`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!antwort.ok) await fehlerAus(antwort, "fish.audio");
    const daten = (await antwort.json()) as { _id?: string };
    if (!daten._id) throw new ChatFehler("fish.audio hat keine Modell-Id geliefert.");
    return daten._id;
  }

  async loeschen(externeVoiceId: string): Promise<void> {
    const key = keyPflicht(await this.keyQuelle(), "fish.audio");
    const antwort = await this.fetchFn(
      `${this.basisUrl}/model/${encodeURIComponent(externeVoiceId)}`,
      { method: "DELETE", headers: { Authorization: `Bearer ${key}` } },
    );
    if (!antwort.ok && antwort.status !== 404) await fehlerAus(antwort, "fish.audio");
    await antwort.body?.cancel().catch(() => {});
  }

  async testen(): Promise<void> {
    const key = keyPflicht(await this.keyQuelle(), "fish.audio");
    const antwort = await this.fetchFn(`${this.basisUrl}/model?self=true&page_size=1`, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!antwort.ok) await fehlerAus(antwort, "fish.audio");
    await antwort.body?.cancel().catch(() => {});
  }
}
