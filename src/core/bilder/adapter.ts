// Bild-Adapter (3.1/3.2) nach Merkulys Providern: OpenAI (JSON + multipart-Edit mit Maske),
// xAI Imagine (JSON, aspect_ratio-Mapping, Edits mit Data-URLs, keine Maske, max. 3 Quellbilder),
// Gemini (generateContent mit responseModalities IMAGE; Edit = Bild-inline_data + Prompt).
import { BildFehler, type BildAnfrage, type BildErgebnis, type BildProvider } from "./typen";
import { base64ZuBytes } from "@/core/anhaenge/bilder";
import { fehlerMeldung, type FetchFn, type KeyQuelle } from "@/core/provider/openai";
import type { ProviderId } from "@/core/provider/provider";

async function pruefeAntwort(anbieter: string, antwort: Response): Promise<void> {
  if (!antwort.ok) {
    await antwort.body?.cancel().catch(() => {});
    throw new BildFehler(fehlerMeldung(antwort.status, anbieter), antwort.status);
  }
}

function brauchtKey(anbieter: string, key: string | null): asserts key is string {
  if (!key) {
    throw new BildFehler(
      `Für ${anbieter} ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys).`,
    );
  }
}

/** OpenAI gpt-image: /v1/images/generations (JSON) und /v1/images/edits (multipart, Maske möglich). */
export class OpenAiBildProvider implements BildProvider {
  readonly id: ProviderId = "openai";
  readonly masken = true;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl = "https://api.openai.com/v1",
  ) {}

  async erzeugen(a: BildAnfrage): Promise<BildErgebnis> {
    const key = await this.keyQuelle();
    brauchtKey("OpenAI", key);
    // Validierung wie Merkuly: nur bekannte Werte durchlassen
    const quality = ["low", "medium", "high", "auto"].includes(a.qualitaet) ? a.qualitaet : "auto";
    const size = ["1024x1024", "1024x1536", "1536x1024", "auto"].includes(a.groesse)
      ? a.groesse
      : "1024x1024";
    const antwort = await this.fetchFn(`${this.basisUrl}/images/generations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key.trim()}` },
      body: JSON.stringify({ model: a.modell, prompt: a.prompt, n: 1, size, quality }),
    });
    await pruefeAntwort("OpenAI", antwort);
    return leseB64("OpenAI", await antwort.json());
  }

  async bearbeiten(a: BildAnfrage): Promise<BildErgebnis> {
    const key = await this.keyQuelle();
    brauchtKey("OpenAI", key);
    const form = new FormData();
    form.set("model", a.modell);
    form.set("prompt", a.prompt);
    for (const bild of a.bilder ?? []) {
      form.append(
        "image[]",
        new Blob([base64ZuBytes(bild.base64).slice().buffer], { type: bild.mime }),
        "bild.png",
      );
    }
    if (a.maske) {
      form.set(
        "mask",
        new Blob([base64ZuBytes(a.maske.base64).slice().buffer], { type: a.maske.mime }),
        "maske.png",
      );
    }
    const antwort = await this.fetchFn(`${this.basisUrl}/images/edits`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key.trim()}` },
      body: form,
    });
    await pruefeAntwort("OpenAI", antwort);
    return leseB64("OpenAI", await antwort.json());
  }
}

/** Abbildung der Größen auf xAI-aspect_ratio (Merkuly-Kommentar). */
export function xaiAspectRatio(groesse: string): string | null {
  if (groesse === "1024x1024") return "1:1";
  if (groesse === "1536x1024") return "3:2";
  if (groesse === "1024x1536") return "2:3";
  return null; // auto → Parameter weglassen
}

/** xAI Imagine: JSON-Generations/-Edits, Data-URLs statt multipart, keine Masken, max. 3 Bilder. */
export class XaiBildProvider implements BildProvider {
  readonly id: ProviderId = "xai";
  readonly masken = false;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl = "https://api.x.ai/v1",
  ) {}

  private body(a: BildAnfrage): Record<string, unknown> {
    const body: Record<string, unknown> = {
      model: a.modell,
      prompt: a.prompt,
      response_format: "b64_json",
    };
    const ratio = xaiAspectRatio(a.groesse);
    if (ratio) body.aspect_ratio = ratio;
    if (a.qualitaet !== "auto") body.quality = a.qualitaet;
    return body;
  }

  private async sende(pfad: string, body: Record<string, unknown>): Promise<BildErgebnis> {
    const key = await this.keyQuelle();
    brauchtKey("xAI", key);
    const antwort = await this.fetchFn(`${this.basisUrl}${pfad}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key.trim()}` },
      body: JSON.stringify(body),
    });
    await pruefeAntwort("xAI", antwort);
    return leseB64("xAI", await antwort.json());
  }

  async erzeugen(a: BildAnfrage): Promise<BildErgebnis> {
    return this.sende("/images/generations", this.body(a));
  }

  async bearbeiten(a: BildAnfrage): Promise<BildErgebnis> {
    const bilder = (a.bilder ?? []).slice(0, 3);
    if (bilder.length === 0)
      throw new BildFehler("Für die Bearbeitung wird ein Quellbild benötigt.");
    const body = this.body(a);
    const quellen = bilder.map((b) => ({
      type: "image_url",
      url: `data:${b.mime};base64,${b.base64}`,
    }));
    if (quellen.length === 1) body.image = quellen[0];
    else body.images = quellen;
    return this.sende("/images/edits", body);
  }
}

/** Gemini: generateContent mit responseModalities IMAGE; Edit = Quellbilder als inline_data. */
export class GeminiBildProvider implements BildProvider {
  readonly id: ProviderId = "gemini";
  readonly masken = false;

  constructor(
    private readonly fetchFn: FetchFn,
    private readonly keyQuelle: KeyQuelle,
    private readonly basisUrl = "https://generativelanguage.googleapis.com/v1beta/models",
  ) {}

  private async sende(a: BildAnfrage, mitBildern: boolean): Promise<BildErgebnis> {
    const key = await this.keyQuelle();
    brauchtKey("Google Gemini", key);
    const parts: Record<string, unknown>[] = [{ text: a.prompt }];
    if (mitBildern) {
      for (const bild of a.bilder ?? []) {
        parts.push({ inline_data: { mime_type: bild.mime, data: bild.base64 } });
      }
    }
    const antwort = await this.fetchFn(
      `${this.basisUrl}/${encodeURIComponent(a.modell)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key.trim() },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseModalities: ["IMAGE"] },
        }),
      },
    );
    if (antwort.status === 400) {
      await antwort.body?.cancel().catch(() => {});
      throw new BildFehler(fehlerMeldung(401, "Google Gemini"), 400);
    }
    await pruefeAntwort("Google Gemini", antwort);
    const daten = (await antwort.json()) as {
      candidates?: {
        content?: { parts?: { inline_data?: { mime_type?: string; data?: string } }[] };
      }[];
    };
    const teil = daten.candidates?.[0]?.content?.parts?.find((p) => p.inline_data?.data);
    if (!teil?.inline_data?.data) {
      throw new BildFehler("Google Gemini hat kein Bild geliefert.");
    }
    return { base64: teil.inline_data.data, mime: teil.inline_data.mime_type ?? "image/png" };
  }

  async erzeugen(a: BildAnfrage): Promise<BildErgebnis> {
    return this.sende(a, false);
  }

  async bearbeiten(a: BildAnfrage): Promise<BildErgebnis> {
    if ((a.bilder ?? []).length === 0)
      throw new BildFehler("Für die Bearbeitung wird ein Quellbild benötigt.");
    return this.sende(a, true);
  }
}

function leseB64(anbieter: string, daten: unknown): BildErgebnis {
  const d = daten as { data?: { b64_json?: string }[] };
  const b64 = d.data?.[0]?.b64_json;
  if (!b64) throw new BildFehler(`${anbieter} hat kein Bild geliefert.`);
  return { base64: b64, mime: "image/png" };
}
