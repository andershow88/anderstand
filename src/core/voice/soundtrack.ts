// Hintergrundmusik-Zustandsautomat (6.4) – Logik wortgetreu aus Merkulys voice.js:
// EIN Lied je Stimme, Loop, Fade-in 700 ms / Fade-out 600 ms in 40-ms-Schritten,
// Startmodus „stimme" (mit dem Vorlesen) oder „klick" (sofort in der Klick-Geste).

export const FADE_IN_MS = 700;
export const FADE_OUT_MS = 600;
export const FADE_SCHRITT_MS = 40;
export const LAUTSTAERKE_STANDARD = 20;

/** Schmale Audio-Schnittstelle – im Test ein Fake, in der App ein HTMLAudioElement. */
export interface AudioElement {
  volume: number;
  loop: boolean;
  play(): Promise<void>;
  pause(): void;
  setzeZeit(sekunden: number): void;
}

export interface SoundtrackKonfig {
  url: string;
  /** 1–100 Prozent. */
  lautstaerke: number;
  startModus: "stimme" | "klick";
}

export function prozentZuLautstaerke(prozent: number): number {
  const wert = Math.round(prozent);
  if (!Number.isFinite(wert)) return LAUTSTAERKE_STANDARD / 100;
  return Math.max(1, Math.min(100, wert)) / 100;
}

interface Laufzeit {
  setInterval(fn: () => void, ms: number): number;
  clearInterval(id: number): void;
}

/** Kapselt Vorbereiten/Starten/Stoppen mit Fades; Fehler beim Abspielen stören nie das Vorlesen. */
export class SoundtrackAutomat {
  private audio: AudioElement | null = null;
  private urlAktiv: string | null = null;
  private ziel = LAUTSTAERKE_STANDARD / 100;
  private fadeId: number | null = null;
  private laeuft = false;

  constructor(
    private readonly erzeugeAudio: (url: string) => AudioElement,
    private readonly laufzeit: Laufzeit = {
      setInterval: (fn, ms) => window.setInterval(fn, ms),
      clearInterval: (id) => window.clearInterval(id),
    },
  ) {}

  get aktiv(): boolean {
    return this.laeuft;
  }

  /** Lädt das Lied schon, während die Stimme noch erzeugt wird (Merkuly-Muster). */
  vorbereiten(konfig: SoundtrackKonfig): void {
    this.ziel = prozentZuLautstaerke(konfig.lautstaerke);
    if (this.audio && this.urlAktiv === konfig.url) return;
    this.entsorgen();
    this.audio = this.erzeugeAudio(konfig.url);
    this.urlAktiv = konfig.url;
    this.audio.loop = true;
    try {
      this.audio.volume = 0;
    } catch {
      // iOS erlaubt keine Lautstärke-Steuerung – dann eben ohne Fade
    }
  }

  /** Startet mit Fade-in; Autoplay-Fehler werden geschluckt. */
  starten(): void {
    if (!this.audio || this.laeuft) return;
    this.laeuft = true;
    void this.audio.play().catch(() => {
      this.laeuft = false;
    });
    this.fadeZu(this.ziel, FADE_IN_MS);
  }

  /** Lautstärke einer laufenden Wiedergabe nachziehen (gleiches Lied, neue Konfig). */
  abgleichen(konfig: SoundtrackKonfig | null): void {
    if (!konfig) {
      this.stoppen();
      return;
    }
    if (this.laeuft && this.urlAktiv === konfig.url) {
      this.ziel = prozentZuLautstaerke(konfig.lautstaerke);
      this.fadeZu(this.ziel, 300);
      return;
    }
    this.vorbereiten(konfig);
  }

  /** Fade-out, dann Pause und zurückspulen. */
  stoppen(): void {
    if (!this.audio || !this.laeuft) return;
    this.laeuft = false;
    const audio = this.audio;
    this.fadeZu(0, FADE_OUT_MS, () => {
      audio.pause();
      audio.setzeZeit(0);
    });
  }

  entsorgen(): void {
    if (this.fadeId !== null) this.laufzeit.clearInterval(this.fadeId);
    this.fadeId = null;
    this.audio?.pause();
    this.audio = null;
    this.urlAktiv = null;
    this.laeuft = false;
  }

  private fadeZu(ziel: number, dauerMs: number, fertig?: () => void): void {
    if (!this.audio) return;
    if (this.fadeId !== null) this.laufzeit.clearInterval(this.fadeId);
    const audio = this.audio;
    const start = audio.volume;
    const schritte = Math.max(1, Math.round(dauerMs / FADE_SCHRITT_MS));
    let schritt = 0;
    this.fadeId = this.laufzeit.setInterval(() => {
      schritt += 1;
      const anteil = Math.min(1, schritt / schritte);
      try {
        audio.volume = start + (ziel - start) * anteil;
      } catch {
        // Lautstärke nicht steuerbar – Fade überspringen
      }
      if (anteil >= 1) {
        if (this.fadeId !== null) this.laufzeit.clearInterval(this.fadeId);
        this.fadeId = null;
        fertig?.();
      }
    }, FADE_SCHRITT_MS);
  }
}
