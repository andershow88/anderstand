import { asc, eq } from "drizzle-orm";
import type { AppDb } from "../client";
import { suggestions, type SuggestionRow } from "../schema";

/** Vorschlags-Chips je Bereich (1.7): Seed aus der Migration, hier pflegbar. */
export class VorschlaegeRepository {
  constructor(private readonly db: AppDb) {}

  async fuerBereich(bereich: string): Promise<SuggestionRow[]> {
    const alle = await this.db
      .select()
      .from(suggestions)
      .where(eq(suggestions.bereich, bereich))
      .orderBy(asc(suggestions.reihenfolge), asc(suggestions.id));
    return alle.filter((s) => s.aktiv);
  }

  async alle(): Promise<SuggestionRow[]> {
    return this.db
      .select()
      .from(suggestions)
      .orderBy(asc(suggestions.bereich), asc(suggestions.reihenfolge), asc(suggestions.id));
  }

  async anlegen(bereich: string, text: string): Promise<void> {
    const vorhandene = await this.alle();
    const maxReihenfolge = Math.max(
      -1,
      ...vorhandene.filter((s) => s.bereich === bereich).map((s) => s.reihenfolge),
    );
    await this.db.insert(suggestions).values({ bereich, text, reihenfolge: maxReihenfolge + 1 });
  }

  async setzeAktiv(id: number, aktiv: boolean): Promise<void> {
    await this.db.update(suggestions).set({ aktiv }).where(eq(suggestions.id, id));
  }

  async loeschen(id: number): Promise<void> {
    await this.db.delete(suggestions).where(eq(suggestions.id, id));
  }
}
