import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { VorschlaegeRepository } from "./vorschlaege";

let repo: VorschlaegeRepository;

beforeEach(() => {
  repo = new VorschlaegeRepository(createDb(testDatenbank().proxy));
});

describe("VorschlaegeRepository", () => {
  it("liefert die Seed-Chips aus der Migration in Reihenfolge", async () => {
    const chat = await repo.fuerBereich("chat");
    expect(chat.map((s) => s.text)).toEqual([
      "Formuliere diese E-Mail freundlicher",
      "Fasse diesen Text zusammen",
      "Erkläre mir einen Begriff",
      "Übersetze ins Englische",
    ]);
    expect(await repo.fuerBereich("werkzeuge")).toEqual([]);
  });

  it("legt neue Chips ans Ende, deaktiviert und löscht", async () => {
    await repo.anlegen("chat", "Neuer Chip");
    const chat = await repo.fuerBereich("chat");
    expect(chat.at(-1)?.text).toBe("Neuer Chip");
    await repo.setzeAktiv(chat[0].id, false);
    expect((await repo.fuerBereich("chat")).map((s) => s.text)).not.toContain(chat[0].text);
    await repo.loeschen(chat[1].id);
    expect((await repo.alle()).some((s) => s.id === chat[1].id)).toBe(false);
  });
});
