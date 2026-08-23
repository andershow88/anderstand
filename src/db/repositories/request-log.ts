import { desc } from "drizzle-orm";
import type { AppDb } from "../client";
import { requestLog, type RequestLogEintrag, type RequestLogRow } from "../schema";

/** Anfrage-Protokoll (docs/02 §4): eine Zeile je KI-/Voice-/Register-Anfrage, ohne Inhalte. */
export class RequestLogRepository {
  constructor(private readonly db: AppDb) {}

  async eintragen(eintrag: Omit<RequestLogEintrag, "id">): Promise<void> {
    await this.db.insert(requestLog).values(eintrag);
  }

  /** Neueste Einträge zuerst (Auswertung 7.1 baut darauf auf). */
  async letzte(anzahl: number): Promise<RequestLogRow[]> {
    return this.db
      .select()
      .from(requestLog)
      .orderBy(desc(requestLog.zeitpunkt), desc(requestLog.id))
      .limit(anzahl);
  }
}
