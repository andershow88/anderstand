// Mail-Repository (6.5): importierte Nachrichten mit Status/Markierungen.
import { desc, eq } from "drizzle-orm";
import type { AppDb } from "../client";
import { mailMessages, type MailRow } from "../schema";
import type { ImportierteMail } from "@/core/mail/msg-import";

export class MailRepository {
  constructor(private readonly db: AppDb) {}

  async importieren(mail: ImportierteMail): Promise<number> {
    const ergebnis = await this.db
      .insert(mailMessages)
      .values({
        betreff: mail.betreff,
        absenderName: mail.absenderName,
        absenderAdresse: mail.absenderAdresse,
        an: mail.an,
        cc: mail.cc,
        empfangenAm: mail.empfangenAm,
        prioritaet: mail.prioritaet,
        inhalt: mail.inhalt,
        anhaenge: JSON.stringify(mail.anhaenge),
        importiertAm: new Date(),
      })
      .returning({ id: mailMessages.id })
      .get();
    return ergebnis.id;
  }

  async liste(): Promise<MailRow[]> {
    return this.db
      .select()
      .from(mailMessages)
      .orderBy(desc(mailMessages.empfangenAm), desc(mailMessages.id));
  }

  async nachId(id: number): Promise<MailRow | undefined> {
    return this.db.select().from(mailMessages).where(eq(mailMessages.id, id)).get();
  }

  async setzeStatus(id: number, status: "offen" | "erledigt"): Promise<void> {
    await this.db.update(mailMessages).set({ status }).where(eq(mailMessages.id, id));
  }

  async setzeWichtig(id: number, wichtig: boolean): Promise<void> {
    await this.db.update(mailMessages).set({ wichtig }).where(eq(mailMessages.id, id));
  }

  async setzeGelesen(id: number): Promise<void> {
    await this.db.update(mailMessages).set({ gelesen: true }).where(eq(mailMessages.id, id));
  }

  async loeschen(id: number): Promise<void> {
    await this.db.delete(mailMessages).where(eq(mailMessages.id, id));
  }
}
