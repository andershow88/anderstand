// Wissensbasis-Repositories (4.1/4.2): Dokumente + Chunks. k-NN läuft als SQL über
// vec_distance_cosine (sqlite-vec, in Tests nachgebaut) – Embeddings als JSON-Text (ADR 0009).
import { asc, desc, eq, sql } from "drizzle-orm";
import type { AppDb } from "../client";
import { chunks, documents, type ChunkRow, type DocumentRow } from "../schema";
import type { ChunkTreffer } from "@/core/rag/dialog";

export interface NeuesDokument {
  dateiname: string;
  mime: string | null;
  groesseBytes: number;
  seiten: number | null;
  beschreibung: string | null;
  pfad: string;
}

export interface NeuerChunk {
  chunkIndex: number;
  seiteVon: number | null;
  inhalt: string;
  embedding: number[];
}

export class DokumenteRepository {
  constructor(private readonly db: AppDb) {}

  async anlegen(dokument: NeuesDokument): Promise<number> {
    const ergebnis = await this.db
      .insert(documents)
      .values({ ...dokument, status: "neu", hochgeladenAm: new Date() })
      .returning({ id: documents.id })
      .get();
    return ergebnis.id;
  }

  async liste(): Promise<DocumentRow[]> {
    return this.db.select().from(documents).orderBy(desc(documents.hochgeladenAm));
  }

  async nachId(id: number): Promise<DocumentRow | undefined> {
    return this.db.select().from(documents).where(eq(documents.id, id)).get();
  }

  async setzeAktiv(id: number, aktiv: boolean): Promise<void> {
    await this.db.update(documents).set({ aktiv }).where(eq(documents.id, id));
  }

  /** Während des Laufs raus aus der Suche: Status „indexierung" (siehe Start-Hygiene). */
  async setzeIndexierung(id: number): Promise<void> {
    await this.db.update(documents).set({ status: "indexierung" }).where(eq(documents.id, id));
  }

  /** Dokumente, deren Index-Lauf vom App-Ende unterbrochen wurde. */
  async inIndexierung(): Promise<DocumentRow[]> {
    return this.db.select().from(documents).where(eq(documents.status, "indexierung"));
  }

  async setzeFehler(id: number, meldung: string, chunkAnzahl: number): Promise<void> {
    await this.db
      .update(documents)
      .set({ status: "fehler", statusMeldung: meldung.slice(0, 400), chunkAnzahl })
      .where(eq(documents.id, id));
  }

  /** Zurück auf „neu" (z. B. nach Abbruch) – Chunks bleiben gelöscht. */
  async setzeNeu(id: number, meldung: string | null): Promise<void> {
    await this.db
      .update(documents)
      .set({ status: "neu", statusMeldung: meldung, chunkAnzahl: 0, indiziertAm: null })
      .where(eq(documents.id, id));
  }

  async setzeIndiziert(id: number, chunkAnzahl: number, embeddingModell: string): Promise<void> {
    await this.db
      .update(documents)
      .set({
        status: "indiziert",
        statusMeldung: null,
        chunkAnzahl,
        embeddingModell,
        indiziertAm: new Date(),
      })
      .where(eq(documents.id, id));
  }

  /** Löscht das Dokument; Chunks fallen per ON DELETE CASCADE mit. */
  async loeschen(id: number): Promise<void> {
    await this.db.delete(documents).where(eq(documents.id, id));
  }
}

export class ChunksRepository {
  constructor(private readonly db: AppDb) {}

  /** Ersetzt den Chunk-Bestand eines Dokuments (Reindex-Fall wie Merkuly). */
  async loescheFuerDokument(documentId: number): Promise<void> {
    await this.db.delete(chunks).where(eq(chunks.documentId, documentId));
  }

  async anhaengen(documentId: number, chunk: NeuerChunk): Promise<void> {
    await this.db.insert(chunks).values({
      documentId,
      chunkIndex: chunk.chunkIndex,
      seiteVon: chunk.seiteVon,
      inhalt: chunk.inhalt,
      textLaenge: chunk.inhalt.length,
      embedding: JSON.stringify(chunk.embedding),
      erstelltAm: new Date(),
    });
  }

  async fuerDokument(documentId: number): Promise<ChunkRow[]> {
    return this.db
      .select()
      .from(chunks)
      .where(eq(chunks.documentId, documentId))
      .orderBy(asc(chunks.chunkIndex));
  }

  /**
   * k-NN über alle aktiven, indizierten Dokumente: Kosinus-Distanz aufsteigend.
   * `nurDokumentIds` schränkt optional auf eine Teilmenge ein (Folgefrage-Boost-Pool).
   */
  async suche(
    frageEmbedding: number[],
    topK: number,
    embeddingModell: string,
    nurDokumentIds?: number[],
  ): Promise<ChunkTreffer[]> {
    const frage = JSON.stringify(frageEmbedding);
    const filter =
      nurDokumentIds && nurDokumentIds.length > 0
        ? sql` AND c.document_id IN (${sql.join(
            nurDokumentIds.map((id) => sql`${id}`),
            sql`, `,
          )})`
        : sql``;
    // Nur Dokumente mit dem AKTIVEN Embedding-Modell: fremde Vektoren hätten andere
    // Dimensionen – der Vergleich wäre bedeutungslos bzw. bräche die Abfrage.
    const zeilen = await this.db.all<[number, number, string, number | null, string, number]>(sql`
      SELECT c.id, c.document_id, d.dateiname, c.seite_von, c.inhalt,
             vec_distance_cosine(c.embedding, ${frage}) AS distanz
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE d.aktiv = 1 AND d.status = 'indiziert'
        AND d.embedding_modell = ${embeddingModell}${filter}
      ORDER BY distanz ASC, c.id ASC
      LIMIT ${topK}`);
    return zeilen.map(([chunkId, documentId, dateiname, seiteVon, inhalt, distanz]) => ({
      chunkId,
      documentId,
      dateiname,
      seiteVon,
      inhalt,
      distanz,
    }));
  }

  /** Kennzahlen für die Übersicht: Chunks gesamt (nur aktive, indizierte Dokumente). */
  async anzahlIndiziert(): Promise<number> {
    const zeile = await this.db.get<[number] | null>(sql`
      SELECT COUNT(*) FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE d.aktiv = 1 AND d.status = 'indiziert'`);
    return zeile?.[0] ?? 0;
  }
}
