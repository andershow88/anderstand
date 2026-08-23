import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { JobsRepository } from "./jobs";

let repo: JobsRepository;

beforeEach(() => {
  const { proxy } = testDatenbank();
  repo = new JobsRepository(createDb(proxy));
});

describe("JobsRepository", () => {
  it("legt Jobs an, meldet Fortschritt und schließt ab", async () => {
    const id = await repo.anlegen("wissensbasis-index", "bericht.pdf", "1");
    expect(await repo.laufende()).toHaveLength(1);

    await repo.fortschritt(id, 41.6, "Chunk 5 von 12");
    let [job] = await repo.letzte(1);
    expect(job.fortschritt).toBe(42);
    expect(job.meldung).toBe("Chunk 5 von 12");

    await repo.abschliessen(id, "fertig");
    [job] = await repo.letzte(1);
    expect(job.status).toBe("fertig");
    expect(job.fortschritt).toBe(100);
    expect(await repo.laufende()).toEqual([]);
  });

  it("deckelt Fortschritt auf 0–100 und markiert Abbruch ohne 100 %", async () => {
    const id = await repo.anlegen("wissensbasis-index", null, null);
    await repo.fortschritt(id, 250);
    await repo.abschliessen(id, "abgebrochen", "Vom Nutzer abgebrochen.");
    const [job] = await repo.letzte(1);
    expect(job.fortschritt).toBe(100);
    expect(job.status).toBe("abgebrochen");
  });

  it("räumt verwaiste laufende Jobs auf und kürzt die Historie", async () => {
    await repo.anlegen("wissensbasis-index", null, null);
    await repo.verwaisteAufraeumen();
    const [verwaist] = await repo.letzte(1);
    expect(verwaist.status).toBe("fehler");
    expect(verwaist.meldung).toMatch(/unterbrochen/);

    for (let i = 0; i < 5; i++) {
      const id = await repo.anlegen("t", null, null);
      await repo.abschliessen(id, "fertig");
    }
    await repo.historieKuerzen(3);
    expect(await repo.letzte(10)).toHaveLength(3);
  });
});
