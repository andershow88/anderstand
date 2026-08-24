import { asc, eq, sql } from "drizzle-orm";
import type { AppDb } from "../client";
import { models, type ModelEintrag, type ModelRow } from "../schema";

/** Verwaltete Modelle (1.3): Liste, Anlegen, Ändern, Reihenfolge. */
export class ModelleRepository {
  constructor(private readonly db: AppDb) {}

  async liste(typ?: string): Promise<ModelRow[]> {
    const basis = this.db.select().from(models).orderBy(asc(models.reihenfolge), asc(models.id));
    return typ ? basis.where(eq(models.typ, typ)) : basis;
  }

  async aktiveTextmodelle(): Promise<ModelRow[]> {
    const alle = await this.liste("text");
    return alle.filter((m) => m.aktiv);
  }

  async anlegen(eintrag: Omit<ModelEintrag, "id" | "reihenfolge">): Promise<number> {
    const alle = await this.liste();
    // Duplikate nur innerhalb EINES Anbieters blocken – derselbe technische Name darf
    // bei OpenAI UND Azure existieren (z. B. Chat dort, Websuche hier)
    const doppelt = alle.some(
      (m) => m.provider === eintrag.provider && m.technischerName === eintrag.technischerName,
    );
    if (doppelt) {
      throw new Error(
        `„${eintrag.technischerName}" existiert bei diesem Anbieter bereits – bei einem anderen Anbieter ist derselbe Name möglich.`,
      );
    }
    const reihenfolge = alle.length === 0 ? 0 : Math.max(...alle.map((m) => m.reihenfolge)) + 1;
    const ergebnis = await this.db
      .insert(models)
      .values({ ...eintrag, reihenfolge })
      .returning({ id: models.id })
      .get();
    return ergebnis.id;
  }

  /** Legt einen Vorschlag an, wenn Provider+technischer Name noch nicht existieren. */
  async anlegenWennNeu(eintrag: Omit<ModelEintrag, "id" | "reihenfolge">): Promise<boolean> {
    const alle = await this.liste();
    const vorhanden = alle.some(
      (m) => m.provider === eintrag.provider && m.technischerName === eintrag.technischerName,
    );
    if (vorhanden) return false;
    await this.anlegen(eintrag);
    return true;
  }

  async aktualisieren(id: number, aenderung: Partial<Omit<ModelEintrag, "id">>): Promise<void> {
    await this.db.update(models).set(aenderung).where(eq(models.id, id));
  }

  async loeschen(id: number): Promise<void> {
    await this.db.delete(models).where(eq(models.id, id));
  }

  /** Tauscht die Reihenfolge mit dem Nachbarn (hoch/runter in der Liste). */
  async verschieben(id: number, richtung: "hoch" | "runter"): Promise<void> {
    const alle = await this.liste();
    const index = alle.findIndex((m) => m.id === id);
    if (index < 0) return;
    const nachbar = richtung === "hoch" ? alle[index - 1] : alle[index + 1];
    if (!nachbar) return;
    const eigene = alle[index];
    // Ein einzelnes UPDATE: über den SQLite-Proxy atomar, damit zwei schnelle Klicks
    // keine doppelten reihenfolge-Werte hinterlassen können.
    await this.db.run(sql`
      UPDATE models
      SET reihenfolge = CASE id
        WHEN ${eigene.id} THEN ${nachbar.reihenfolge}
        WHEN ${nachbar.id} THEN ${eigene.reihenfolge}
      END
      WHERE id IN (${eigene.id}, ${nachbar.id})`);
  }
}
