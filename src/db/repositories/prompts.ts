import { asc, eq } from "drizzle-orm";
import type { AppDb } from "../client";
import { prompts, type PromptRow } from "../schema";

/** Prompt-Vorlagen (1.8). */
export class PromptsRepository {
  constructor(private readonly db: AppDb) {}

  async alle(): Promise<PromptRow[]> {
    const zeilen = await this.db.select().from(prompts).orderBy(asc(prompts.id));
    // Deutsche Sortierung (SQLite sortiert Umlaute byte-orientiert hinter Z)
    return zeilen.sort(
      (a, b) => a.kategorie.localeCompare(b.kategorie, "de") || a.name.localeCompare(b.name, "de"),
    );
  }

  async anlegen(name: string, inhalt: string, kategorie = "Allgemein"): Promise<void> {
    await this.db
      .insert(prompts)
      .values({ name: name.trim(), inhalt, kategorie: kategorie.trim() || "Allgemein" });
  }

  async aktualisieren(
    id: number,
    werte: { name?: string; inhalt?: string; kategorie?: string },
  ): Promise<void> {
    await this.db.update(prompts).set(werte).where(eq(prompts.id, id));
  }

  async loeschen(id: number): Promise<void> {
    await this.db.delete(prompts).where(eq(prompts.id, id));
  }
}
