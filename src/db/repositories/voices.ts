// Stimmen + Hintergrundmusik (6.1/6.3/6.4): Systemstimmen aus dem Seed, geklonte dazu.
import { asc, eq } from "drizzle-orm";
import type { AppDb } from "../client";
import { soundtracks, voices, type SoundtrackRow, type VoiceRow } from "../schema";

export interface NeueStimme {
  name: string;
  provider: string;
  externeVoiceId: string;
  samplePfad: string | null;
}

export class VoicesRepository {
  constructor(private readonly db: AppDb) {}

  async liste(): Promise<VoiceRow[]> {
    return this.db.select().from(voices).orderBy(asc(voices.name));
  }

  async nachId(id: number): Promise<VoiceRow | undefined> {
    return this.db.select().from(voices).where(eq(voices.id, id)).get();
  }

  async anlegen(stimme: NeueStimme): Promise<number> {
    const ergebnis = await this.db
      .insert(voices)
      .values({ ...stimme, istSystem: false, erstelltAm: new Date() })
      .returning({ id: voices.id })
      .get();
    return ergebnis.id;
  }

  /** System-Stimmen sind unlöschbar; Soundtrack fällt per Cascade mit. */
  async loeschen(id: number): Promise<void> {
    const stimme = await this.nachId(id);
    if (!stimme) return;
    if (stimme.istSystem) throw new Error("System-Stimmen können nicht gelöscht werden.");
    await this.db.delete(voices).where(eq(voices.id, id));
  }

  async soundtrackFuer(voiceId: number): Promise<SoundtrackRow | undefined> {
    return this.db.select().from(soundtracks).where(eq(soundtracks.voiceId, voiceId)).get();
  }

  async alleSoundtracks(): Promise<SoundtrackRow[]> {
    return this.db.select().from(soundtracks);
  }

  async soundtrackSetzen(
    voiceId: number,
    eintrag: { pfad: string; lautstaerke: number; startModus: "stimme" | "klick" },
  ): Promise<void> {
    const lautstaerke = Math.max(1, Math.min(100, Math.round(eintrag.lautstaerke)));
    const vorhanden = await this.soundtrackFuer(voiceId);
    if (vorhanden) {
      await this.db
        .update(soundtracks)
        .set({ pfad: eintrag.pfad, lautstaerke, startModus: eintrag.startModus })
        .where(eq(soundtracks.voiceId, voiceId));
      return;
    }
    await this.db.insert(soundtracks).values({
      voiceId,
      pfad: eintrag.pfad,
      lautstaerke,
      startModus: eintrag.startModus,
      erstelltAm: new Date(),
    });
  }

  /** Nur Lautstärke/Startmodus ändern, ohne neue Datei. */
  async soundtrackEinstellungen(
    voiceId: number,
    lautstaerke: number,
    startModus: "stimme" | "klick",
  ): Promise<void> {
    await this.db
      .update(soundtracks)
      .set({ lautstaerke: Math.max(1, Math.min(100, Math.round(lautstaerke))), startModus })
      .where(eq(soundtracks.voiceId, voiceId));
  }

  async soundtrackEntfernen(voiceId: number): Promise<void> {
    await this.db.delete(soundtracks).where(eq(soundtracks.voiceId, voiceId));
  }
}
