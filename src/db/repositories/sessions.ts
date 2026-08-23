import { eq, inArray, sql } from "drizzle-orm";
import type { AppDb } from "../client";
import { attachments, messages, sessions, type MessageRow, type SessionRow } from "../schema";

/** Kanäle mit eigenem Verlauf (docs/02 §4). */
export type Kanal = "chat" | "witz" | "dokument" | "url" | "wissensbasis";

export interface NeueNachricht {
  rolle: "system" | "user" | "assistant";
  inhalt: string;
  modell?: string | null;
  provider?: string | null;
  tokensEingabe?: number | null;
  tokensAusgabe?: number | null;
  tokensCache?: number | null;
  preisUsd?: number | null;
  quellen?: string | null;
}

export interface SuchTreffer {
  sessionId: number;
  titel: string;
  kanal: string;
  /** Ausschnitt der Fundstelle (FTS5-snippet, Fundwort mit »« markiert). */
  ausschnitt: string;
}

/** Verläufe: Sessions samt Nachrichten, Titelpflege, Umbenennen/Löschen, FTS5-Suche. */
export class SessionsRepository {
  constructor(
    private readonly db: AppDb,
    private readonly jetzt: () => Date = () => new Date(),
  ) {}

  /** Legt eine Session an; der Titel wird aus der ersten Nutzernachricht gekürzt gepflegt. */
  async erstellen(kanal: Kanal, titel: string): Promise<number> {
    const zeit = this.jetzt();
    const ergebnis = await this.db
      .insert(sessions)
      .values({ kanal, titel: kuerzeTitel(titel), erstelltAm: zeit, aktualisiertAm: zeit })
      .returning({ id: sessions.id })
      .get();
    return ergebnis.id;
  }

  /** Wissensbasis (4.3): Dokument-Ids der letzten Antwort für den Folgefrage-Boost merken. */
  async setzeLetzteDokIds(id: number, dokIds: number[]): Promise<void> {
    await this.db
      .update(sessions)
      .set({ letzteDokIds: dokIds.length > 0 ? JSON.stringify(dokIds) : null })
      .where(eq(sessions.id, id));
  }

  async umbenennen(id: number, titel: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ titel: kuerzeTitel(titel) })
      .where(eq(sessions.id, id));
  }

  async loeschen(id: number): Promise<void> {
    // ON DELETE CASCADE räumt Nachrichten und Anhänge mit ab (FK aktiv, siehe db.rs)
    await this.db.delete(sessions).where(eq(sessions.id, id));
  }

  /** Relativpfade aller Anhangsdateien einer Session – zum Aufräumen unter files/ vor dem Löschen. */
  async anhangPfade(sessionId: number): Promise<string[]> {
    const zeilen = await this.db
      .select({ pfad: attachments.pfad })
      .from(attachments)
      .innerJoin(messages, eq(attachments.messageId, messages.id))
      .where(eq(messages.sessionId, sessionId));
    return zeilen.map((z) => z.pfad);
  }

  async liste(kanal?: Kanal): Promise<SessionRow[]> {
    const abfrage = this.db.select().from(sessions);
    const zeilen = kanal ? await abfrage.where(eq(sessions.kanal, kanal)) : await abfrage;
    return zeilen.sort((a, b) => b.aktualisiertAm.getTime() - a.aktualisiertAm.getTime());
  }

  async nachId(id: number): Promise<SessionRow | undefined> {
    return this.db.select().from(sessions).where(eq(sessions.id, id)).get();
  }

  /** Hängt eine Nachricht an und zieht aktualisiert_am der Session nach. */
  async nachrichtAnhaengen(sessionId: number, nachricht: NeueNachricht): Promise<number> {
    const zeit = this.jetzt();
    const ergebnis = await this.db
      .insert(messages)
      .values({ sessionId, erstelltAm: zeit, ...nachricht })
      .returning({ id: messages.id })
      .get();
    await this.db.update(sessions).set({ aktualisiertAm: zeit }).where(eq(sessions.id, sessionId));
    return ergebnis.id;
  }

  async nachrichten(sessionId: number): Promise<MessageRow[]> {
    return this.db
      .select()
      .from(messages)
      .where(eq(messages.sessionId, sessionId))
      .orderBy(messages.erstelltAm, messages.id);
  }

  async anhangSpeichern(
    messageId: number,
    anhang: { dateiname: string; mime: string; groesseBytes: number; pfad: string },
  ): Promise<void> {
    await this.db.insert(attachments).values({ messageId, ...anhang });
  }

  async anhaengeFuerNachrichten(messageIds: number[]) {
    if (messageIds.length === 0) return [];
    return this.db.select().from(attachments).where(inArray(attachments.messageId, messageIds));
  }

  /**
   * Volltextsuche über Nachrichteninhalte (FTS5). Die Suchbegriffe werden als
   * Präfix-Anfrage verknüpft; FTS5-Sonderzeichen sind durch Anführungszeichen entschärft.
   */
  async suche(begriff: string, limit = 20): Promise<SuchTreffer[]> {
    const anfrage = ftsAnfrage(begriff);
    if (!anfrage) return [];
    // Roh-SQL über den Array-Proxy liefert Zeilen als Arrays in Spaltenreihenfolge
    const roh = await this.db.all<[number, string, string, string]>(sql`
      SELECT s.id, s.titel, s.kanal,
             snippet(messages_fts, 0, '»', '«', ' … ', 12)
      FROM messages_fts
      JOIN messages m ON m.id = messages_fts.rowid
      JOIN sessions s ON s.id = m.session_id
      WHERE messages_fts MATCH ${anfrage}
      ORDER BY rank
      LIMIT ${limit}
    `);
    const zeilen: SuchTreffer[] = roh.map(([sessionId, titel, kanal, ausschnitt]) => ({
      sessionId,
      titel,
      kanal,
      ausschnitt,
    }));
    // je Session nur den besten Treffer zeigen
    const gesehen = new Set<number>();
    return zeilen.filter((z) =>
      gesehen.has(z.sessionId) ? false : (gesehen.add(z.sessionId), true),
    );
  }
}

/** Session-Titel: erste Zeile der Eingabe, auf 60 Zeichen gekürzt. */
export function kuerzeTitel(text: string): string {
  const zeile = text.trim().split("\n")[0].trim() || "Neuer Verlauf";
  // Codepoint-genau kürzen: .slice() auf UTF-16-Einheiten zerreißt Surrogatpaare,
  // und unpaarige Surrogate lehnt die Tauri-IPC (serde_json) komplett ab.
  const zeichen = Array.from(zeile);
  return zeichen.length <= 60 ? zeile : `${zeichen.slice(0, 59).join("").trimEnd()}…`;
}

/** Baut eine sichere FTS5-Anfrage: jedes Wort in Anführungszeichen, mit Präfix-Stern. */
export function ftsAnfrage(begriff: string): string | null {
  const woerter = begriff
    .split(/\s+/)
    .map((w) => w.replaceAll('"', "").trim())
    .filter((w) => w.length > 0);
  if (woerter.length === 0) return null;
  return woerter.map((w) => `"${w}"*`).join(" ");
}
