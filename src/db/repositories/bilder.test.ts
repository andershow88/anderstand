import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { BilderRepository } from "./bilder";

let repo: BilderRepository;
let zeit: Date;

beforeEach(() => {
  zeit = new Date("2026-08-23T10:00:00.000Z");
  repo = new BilderRepository(createDb(testDatenbank().proxy), () => zeit);
});

describe("BilderRepository", () => {
  it("trägt ein, listet neueste zuerst und löscht", async () => {
    const a = await repo.eintragen({
      prompt: "Leuchtturm",
      provider: "openai",
      modell: "gpt-image-1",
      pfad: "files/a.png",
      art: "generiert",
    });
    zeit = new Date("2026-08-23T11:00:00.000Z");
    const b = await repo.eintragen({
      prompt: "Kontrast",
      provider: "xai",
      modell: "grok-imagine-image-2.0",
      pfad: "files/b.png",
      art: "bearbeitet",
    });
    expect((await repo.galerie()).map((x) => x.id)).toEqual([b, a]);
    await repo.loeschen(a);
    expect(await repo.galerie()).toHaveLength(1);
  });
});
