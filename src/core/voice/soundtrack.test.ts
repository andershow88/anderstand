// Soundtrack-Zustandsautomat (docs/04 Teststrategie) – gegen Fake-Audio und Fake-Timer.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FADE_IN_MS,
  FADE_SCHRITT_MS,
  SoundtrackAutomat,
  prozentZuLautstaerke,
  type AudioElement,
} from "./soundtrack";

class FakeAudio implements AudioElement {
  volume = 1;
  loop = false;
  gespielt = 0;
  pausiert = 0;
  zeit = 99;
  playFehler = false;
  play(): Promise<void> {
    this.gespielt += 1;
    return this.playFehler ? Promise.reject(new Error("Autoplay")) : Promise.resolve();
  }
  pause(): void {
    this.pausiert += 1;
  }
  setzeZeit(sekunden: number): void {
    this.zeit = sekunden;
  }
}

let automat: SoundtrackAutomat;
let audios: FakeAudio[];

beforeEach(() => {
  vi.useFakeTimers();
  audios = [];
  automat = new SoundtrackAutomat(
    () => {
      const a = new FakeAudio();
      audios.push(a);
      return a;
    },
    {
      setInterval: (fn, ms) => setInterval(fn, ms) as unknown as number,
      clearInterval: (id) => clearInterval(id),
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
});

const konfig = { url: "blob:lied", lautstaerke: 40, startModus: "stimme" as const };

describe("SoundtrackAutomat", () => {
  it("bereitet mit Loop und Lautstärke 0 vor und faded beim Start auf das Ziel", async () => {
    automat.vorbereiten(konfig);
    expect(audios).toHaveLength(1);
    expect(audios[0].loop).toBe(true);
    expect(audios[0].volume).toBe(0);

    automat.starten();
    expect(automat.aktiv).toBe(true);
    expect(audios[0].gespielt).toBe(1);
    await vi.advanceTimersByTimeAsync(FADE_IN_MS + FADE_SCHRITT_MS);
    expect(audios[0].volume).toBeCloseTo(0.4, 5);
  });

  it("nutzt dieselbe Audio-Instanz bei gleicher URL wieder", () => {
    automat.vorbereiten(konfig);
    automat.vorbereiten({ ...konfig, lautstaerke: 80 });
    expect(audios).toHaveLength(1);
  });

  it("stoppt mit Fade-out, Pause und Zurückspulen", async () => {
    automat.vorbereiten(konfig);
    automat.starten();
    await vi.advanceTimersByTimeAsync(FADE_IN_MS + FADE_SCHRITT_MS);
    automat.stoppen();
    expect(automat.aktiv).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(audios[0].volume).toBe(0);
    expect(audios[0].pausiert).toBeGreaterThan(0);
    expect(audios[0].zeit).toBe(0);
  });

  it("gleicht die Lautstärke bei gleichem Lied nur nach, ohne neu zu starten", async () => {
    automat.vorbereiten(konfig);
    automat.starten();
    await vi.advanceTimersByTimeAsync(FADE_IN_MS + FADE_SCHRITT_MS);
    automat.abgleichen({ ...konfig, lautstaerke: 100 });
    await vi.advanceTimersByTimeAsync(400);
    expect(audios).toHaveLength(1);
    expect(audios[0].volume).toBeCloseTo(1, 5);
    automat.abgleichen(null);
    await vi.advanceTimersByTimeAsync(1000);
    expect(automat.aktiv).toBe(false);
  });

  it("schluckt Autoplay-Fehler, ohne das Vorlesen zu stören", async () => {
    automat.vorbereiten(konfig);
    audios[0].playFehler = true;
    automat.starten();
    await vi.advanceTimersByTimeAsync(10);
    expect(automat.aktiv).toBe(false); // sauber zurückgesetzt, kein throw
  });
});

describe("prozentZuLautstaerke", () => {
  it("klemmt auf 1–100 % und fällt bei Unsinn auf den Standard", () => {
    expect(prozentZuLautstaerke(20)).toBe(0.2);
    expect(prozentZuLautstaerke(0)).toBe(0.01);
    expect(prozentZuLautstaerke(500)).toBe(1);
    expect(prozentZuLautstaerke(Number.NaN)).toBe(0.2);
  });
});
