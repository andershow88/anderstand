import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { ModelleRepository } from "./modelle";
import { MODELL_VORSCHLAEGE } from "@/core/modelle/vorschlaege";

let repo: ModelleRepository;

beforeEach(() => {
  repo = new ModelleRepository(createDb(testDatenbank().proxy));
});

describe("ModelleRepository", () => {
  it("legt Modelle mit fortlaufender Reihenfolge an und filtert nach Typ", async () => {
    for (const v of MODELL_VORSCHLAEGE.openai!) await repo.anlegen(v);
    const text = await repo.liste("text");
    expect(text).toHaveLength(1);
    expect(text[0]).toMatchObject({ technischerName: "gpt-5.5-2026-04-23", aktiv: true });
    expect((await repo.liste()).map((m) => m.reihenfolge)).toEqual([0, 1, 2]);
  });

  it("überspringt vorhandene Vorschläge (anlegenWennNeu)", async () => {
    const v = MODELL_VORSCHLAEGE.openai![0];
    expect(await repo.anlegenWennNeu(v)).toBe(true);
    expect(await repo.anlegenWennNeu(v)).toBe(false);
    expect(await repo.liste()).toHaveLength(1);
  });

  it("deaktiviert, verschiebt und löscht", async () => {
    const a = await repo.anlegen(MODELL_VORSCHLAEGE.openai![0]);
    const b = await repo.anlegen(MODELL_VORSCHLAEGE.gemini![0]);
    await repo.aktualisieren(a, { aktiv: false });
    expect(await repo.aktiveTextmodelle()).toHaveLength(1);
    await repo.verschieben(b, "hoch");
    expect((await repo.liste()).map((m) => m.id)).toEqual([b, a]);
    await repo.verschieben(b, "hoch"); // schon oben: unverändert
    expect((await repo.liste()).map((m) => m.id)).toEqual([b, a]);
    await repo.loeschen(a);
    expect(await repo.liste()).toHaveLength(1);
  });
});
