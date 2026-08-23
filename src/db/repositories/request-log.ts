import { desc, sql } from "drizzle-orm";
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

/** Kennzahlen eines Zeitraums (Auswertung 7.1). */
export interface AuswertungKpis {
  anfragen: number;
  fehler: number;
  tokensEingabe: number;
  tokensAusgabe: number;
  tokensCache: number;
  kostenUsd: number;
}

export interface TagesZeile {
  /** JJJJ-MM-TT in lokaler Zeit – wie das Monatsbudget und die übrige UI. */
  tag: string;
  anfragen: number;
  tokens: number;
  kostenUsd: number;
}

export interface GruppenZeile {
  schluessel: string;
  anfragen: number;
  tokensEingabe: number;
  tokensAusgabe: number;
  tokensCache: number;
  kostenUsd: number;
}

const KPI_SQL = `COUNT(*),
       SUM(CASE WHEN erfolg = 0 THEN 1 ELSE 0 END),
       COALESCE(SUM(tokens_eingabe), 0),
       COALESCE(SUM(tokens_ausgabe), 0),
       COALESCE(SUM(tokens_cache), 0),
       COALESCE(SUM(preis_usd), 0)`;

export class AuswertungRepository {
  constructor(private readonly db: AppDb) {}

  /** Kennzahlen ab dem Zeitpunkt `vonMs` (0 = alles). */
  async kpis(vonMs: number): Promise<AuswertungKpis> {
    const zeile = await this.db.get<[number, number, number, number, number, number] | null>(
      sql.raw(`SELECT ${KPI_SQL} FROM request_log WHERE zeitpunkt >= ${Math.floor(vonMs)}`),
    );
    const [anfragen, fehler, tokensEingabe, tokensAusgabe, tokensCache, kostenUsd] = zeile ?? [
      0, 0, 0, 0, 0, 0,
    ];
    return { anfragen, fehler, tokensEingabe, tokensAusgabe, tokensCache, kostenUsd };
  }

  /** Kosten/Tokens je Tag der letzten `tage` KALENDERtage (aufsteigend, lückenhaft = keine Nutzung). */
  async proTag(tage: number): Promise<TagesZeile[]> {
    // Ab lokalem Tagesanfang – sonst wäre der älteste Balken nur ein Teil-Tag
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (Math.max(1, tage) - 1));
    const vonMs = start.getTime();
    const zeilen = await this.db.all<[string, number, number, number]>(
      sql.raw(`SELECT date(zeitpunkt / 1000, 'unixepoch', 'localtime') AS tag,
              COUNT(*),
              COALESCE(SUM(tokens_eingabe), 0) + COALESCE(SUM(tokens_ausgabe), 0),
              COALESCE(SUM(preis_usd), 0)
       FROM request_log WHERE zeitpunkt >= ${Math.floor(vonMs)}
       GROUP BY tag ORDER BY tag ASC`),
    );
    return zeilen.map(([tag, anfragen, tokens, kostenUsd]) => ({
      tag,
      anfragen,
      tokens,
      kostenUsd,
    }));
  }

  private async gruppiert(spalte: "modell" | "provider" | "feature", vonMs: number) {
    const zeilen = await this.db.all<[string, number, number, number, number, number, number]>(
      sql.raw(`SELECT ${spalte}, ${KPI_SQL} FROM request_log
       WHERE zeitpunkt >= ${Math.floor(vonMs)}
       GROUP BY ${spalte} ORDER BY COALESCE(SUM(preis_usd), 0) DESC, COUNT(*) DESC`),
    );
    return zeilen.map(
      ([schluessel, anfragen, , tokensEingabe, tokensAusgabe, tokensCache, kostenUsd]) => ({
        schluessel,
        anfragen,
        tokensEingabe,
        tokensAusgabe,
        tokensCache,
        kostenUsd,
      }),
    );
  }

  /** ccusage-Stil: Summen je Modell, teuerste zuerst. */
  proModell(vonMs: number): Promise<GruppenZeile[]> {
    return this.gruppiert("modell", vonMs);
  }

  proFeature(vonMs: number): Promise<GruppenZeile[]> {
    return this.gruppiert("feature", vonMs);
  }

  proProvider(vonMs: number): Promise<GruppenZeile[]> {
    return this.gruppiert("provider", vonMs);
  }

  /** Drill-down: Modelle innerhalb eines Features. */
  async modelleFuerFeature(feature: string, vonMs: number): Promise<GruppenZeile[]> {
    const zeilen = await this.db.all<[string, number, number, number, number, number, number]>(sql`
      SELECT modell, COUNT(*),
             SUM(CASE WHEN erfolg = 0 THEN 1 ELSE 0 END),
             COALESCE(SUM(tokens_eingabe), 0),
             COALESCE(SUM(tokens_ausgabe), 0),
             COALESCE(SUM(tokens_cache), 0),
             COALESCE(SUM(preis_usd), 0)
      FROM request_log
      WHERE feature = ${feature} AND zeitpunkt >= ${Math.floor(vonMs)}
      GROUP BY modell ORDER BY COALESCE(SUM(preis_usd), 0) DESC`);
    return zeilen.map(
      ([schluessel, anfragen, , tokensEingabe, tokensAusgabe, tokensCache, kostenUsd]) => ({
        schluessel,
        anfragen,
        tokensEingabe,
        tokensAusgabe,
        tokensCache,
        kostenUsd,
      }),
    );
  }
}
