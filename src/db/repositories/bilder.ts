import { desc, eq } from "drizzle-orm";
import type { AppDb } from "../client";
import { bilder, type BildRow } from "../schema";

/** Bildstudio-Galerie (3.2). */
export class BilderRepository {
  constructor(
    private readonly db: AppDb,
    private readonly jetzt: () => Date = () => new Date(),
  ) {}

  async eintragen(werte: {
    prompt: string;
    provider: string;
    modell: string;
    pfad: string;
    art: "generiert" | "bearbeitet";
  }): Promise<number> {
    const ergebnis = await this.db
      .insert(bilder)
      .values({ ...werte, erstelltAm: this.jetzt() })
      .returning({ id: bilder.id })
      .get();
    return ergebnis.id;
  }

  async galerie(limit = 60): Promise<BildRow[]> {
    return this.db
      .select()
      .from(bilder)
      .orderBy(desc(bilder.erstelltAm), desc(bilder.id))
      .limit(limit);
  }

  async loeschen(id: number): Promise<void> {
    await this.db.delete(bilder).where(eq(bilder.id, id));
  }
}
