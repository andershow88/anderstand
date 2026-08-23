// Tests gegen node:sqlite mit nachgebautem vec_distance_cosine (siehe node-sqlite-proxy).
import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { ChunksRepository, DokumenteRepository } from "./dokumente";

let repo: DokumenteRepository;
let chunksRepo: ChunksRepository;

beforeEach(() => {
  const { proxy } = testDatenbank();
  const db = createDb(proxy);
  repo = new DokumenteRepository(db);
  chunksRepo = new ChunksRepository(db);
});

async function dokumentMitChunks(
  dateiname: string,
  vektoren: number[][],
  aktiv = true,
): Promise<number> {
  const id = await repo.anlegen({
    dateiname,
    mime: "application/pdf",
    groesseBytes: 10,
    seiten: 3,
    beschreibung: null,
    pfad: `files/2026/08/${dateiname}`,
  });
  for (const [i, vektor] of vektoren.entries()) {
    await chunksRepo.anhaengen(id, {
      chunkIndex: i,
      seiteVon: i + 1,
      inhalt: `Chunk ${i} aus ${dateiname}`,
      embedding: vektor,
    });
  }
  await repo.setzeIndiziert(id, vektoren.length, "text-embedding-3-small");
  if (!aktiv) await repo.setzeAktiv(id, false);
  return id;
}

describe("DokumenteRepository", () => {
  it("verwaltet den Lebenszyklus: neu → indiziert → fehler → löschen (Cascade)", async () => {
    const id = await dokumentMitChunks("a.pdf", [[1, 0]]);
    let dok = await repo.nachId(id);
    expect(dok?.status).toBe("indiziert");
    expect(dok?.chunkAnzahl).toBe(1);
    expect(dok?.embeddingModell).toBe("text-embedding-3-small");
    expect(dok?.indiziertAm).toBeInstanceOf(Date);

    await repo.setzeFehler(id, "x".repeat(500), 3);
    dok = await repo.nachId(id);
    expect(dok?.status).toBe("fehler");
    expect(dok?.statusMeldung).toHaveLength(400);

    await repo.loeschen(id);
    expect(await repo.nachId(id)).toBeUndefined();
    expect(await chunksRepo.fuerDokument(id)).toEqual([]);
  });
});

describe("ChunksRepository.suche", () => {
  it("liefert die relevantesten Chunks zuerst (Fake-Embeddings, Akzeptanz 4.2)", async () => {
    await dokumentMitChunks("nah.pdf", [
      [1, 0],
      [0.9, 0.1],
    ]);
    await dokumentMitChunks("fern.pdf", [[0, 1]]);
    const treffer = await chunksRepo.suche([1, 0], 2, "text-embedding-3-small");
    expect(treffer).toHaveLength(2);
    expect(treffer[0].dateiname).toBe("nah.pdf");
    expect(treffer[0].distanz).toBeCloseTo(0, 5);
    expect(treffer[1].dateiname).toBe("nah.pdf");
    expect(treffer.every((t) => t.inhalt.length > 0)).toBe(true);
  });

  it("ignoriert inaktive und nicht indizierte Dokumente", async () => {
    await dokumentMitChunks("aus.pdf", [[1, 0]], false);
    const neuId = await repo.anlegen({
      dateiname: "neu.pdf",
      mime: null,
      groesseBytes: 1,
      seiten: null,
      beschreibung: null,
      pfad: "files/2026/08/neu.pdf",
    });
    await chunksRepo.anhaengen(neuId, {
      chunkIndex: 0,
      seiteVon: null,
      inhalt: "unindiziert",
      embedding: [1, 0],
    });
    expect(await chunksRepo.suche([1, 0], 5, "text-embedding-3-small")).toEqual([]);
    expect(await chunksRepo.anzahlIndiziert()).toBe(0);
  });

  it("filtert optional auf bestimmte Dokumente (Folgefrage-Pool)", async () => {
    const a = await dokumentMitChunks("a.pdf", [[1, 0]]);
    await dokumentMitChunks("b.pdf", [[1, 0]]);
    const nurA = await chunksRepo.suche([1, 0], 5, "text-embedding-3-small", [a]);
    expect(nurA).toHaveLength(1);
    expect(nurA[0].documentId).toBe(a);
  });

  it("filtert auf das aktive Embedding-Modell (Dimension-Mismatch-Schutz)", async () => {
    await dokumentMitChunks("alt.pdf", [[1, 0]]);
    expect(await chunksRepo.suche([1, 0], 5, "anderes-modell")).toEqual([]);
    expect(await chunksRepo.suche([1, 0], 5, "text-embedding-3-small")).toHaveLength(1);
  });

  it("nimmt Dokumente im Status indexierung aus der Suche und findet sie zur Hygiene", async () => {
    const id = await dokumentMitChunks("lauf.pdf", [[1, 0]]);
    await repo.setzeIndexierung(id);
    expect(await chunksRepo.suche([1, 0], 5, "text-embedding-3-small")).toEqual([]);
    expect((await repo.inIndexierung()).map((d) => d.id)).toEqual([id]);
  });

  it("weist doppelte chunk_index je Dokument hart ab (UNIQUE)", async () => {
    const id = await dokumentMitChunks("a.pdf", [[1, 0]]);
    await expect(
      chunksRepo.anhaengen(id, {
        chunkIndex: 0,
        seiteVon: null,
        inhalt: "doppelt",
        embedding: [0, 1],
      }),
    ).rejects.toThrow();
  });

  it("ersetzt den Chunk-Bestand beim Reindex", async () => {
    const id = await dokumentMitChunks("a.pdf", [[1, 0]]);
    await chunksRepo.loescheFuerDokument(id);
    await chunksRepo.anhaengen(id, {
      chunkIndex: 0,
      seiteVon: null,
      inhalt: "neuer Inhalt",
      embedding: [0, 1],
    });
    const alle = await chunksRepo.fuerDokument(id);
    expect(alle).toHaveLength(1);
    expect(alle[0].inhalt).toBe("neuer Inhalt");
  });
});
