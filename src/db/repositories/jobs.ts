// Job-Repository (4.1): Hintergrund-Jobs mit Status und Fortschritt – die UI liest hieraus,
// abgebrochen wird über die In-Memory-Registry im App-Service (AbortController).
import { desc, eq, inArray, sql } from "drizzle-orm";
import type { AppDb } from "../client";
import { jobs, type JobRow } from "../schema";

export type JobStatus = "laeuft" | "fertig" | "fehler" | "abgebrochen";

export class JobsRepository {
  constructor(private readonly db: AppDb) {}

  async anlegen(typ: string, meldung: string | null, kontext: string | null): Promise<number> {
    const zeit = new Date();
    const ergebnis = await this.db
      .insert(jobs)
      .values({ typ, status: "laeuft", meldung, kontext, erstelltAm: zeit, aktualisiertAm: zeit })
      .returning({ id: jobs.id })
      .get();
    return ergebnis.id;
  }

  async fortschritt(id: number, prozent: number, meldung?: string): Promise<void> {
    await this.db
      .update(jobs)
      .set({
        fortschritt: Math.max(0, Math.min(100, Math.round(prozent))),
        ...(meldung !== undefined ? { meldung } : {}),
        aktualisiertAm: new Date(),
      })
      .where(eq(jobs.id, id));
  }

  async abschliessen(id: number, status: Exclude<JobStatus, "laeuft">, meldung?: string) {
    await this.db
      .update(jobs)
      .set({
        status,
        ...(status === "fertig" ? { fortschritt: 100 } : {}),
        ...(meldung !== undefined ? { meldung } : {}),
        aktualisiertAm: new Date(),
      })
      .where(eq(jobs.id, id));
  }

  async laufende(): Promise<JobRow[]> {
    return this.db
      .select()
      .from(jobs)
      .where(eq(jobs.status, "laeuft"))
      .orderBy(desc(jobs.erstelltAm));
  }

  async letzte(anzahl: number): Promise<JobRow[]> {
    return this.db.select().from(jobs).orderBy(desc(jobs.erstelltAm)).limit(anzahl);
  }

  /** App-Start-Hygiene: verwaiste „laufende" Jobs aus früheren Sitzungen als Fehler markieren. */
  async verwaisteAufraeumen(): Promise<void> {
    await this.db
      .update(jobs)
      .set({
        status: "fehler",
        meldung: "Beim Beenden der App unterbrochen.",
        aktualisiertAm: new Date(),
      })
      .where(eq(jobs.status, "laeuft"));
  }

  /** Historie klein halten: nur die letzten `behalten` abgeschlossenen Jobs behalten. */
  async historieKuerzen(behalten: number): Promise<void> {
    const alte = await this.db.all<[number]>(sql`
      SELECT id FROM jobs WHERE status != 'laeuft'
      ORDER BY erstellt_am DESC LIMIT -1 OFFSET ${behalten}`);
    const ids = alte.map(([id]) => id);
    if (ids.length > 0) await this.db.delete(jobs).where(inArray(jobs.id, ids));
  }
}
