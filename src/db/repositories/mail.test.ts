import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { MailRepository } from "./mail";

let repo: MailRepository;

beforeEach(() => {
  const { proxy } = testDatenbank();
  repo = new MailRepository(createDb(proxy));
});

const mail = {
  betreff: "Test",
  absenderName: "Max",
  absenderAdresse: "max@example.org",
  an: "ich@example.org",
  cc: "",
  empfangenAm: new Date("2026-08-20T10:00:00Z"),
  prioritaet: "hoch" as const,
  inhalt: "Hallo!",
  anhaenge: [{ name: "a.pdf", groesseBytes: 100 }],
};

describe("MailRepository", () => {
  it("importiert, listet nach Empfangsdatum und pflegt Markierungen", async () => {
    const alt = await repo.importieren({ ...mail, empfangenAm: new Date("2026-08-01T10:00:00Z") });
    const neu = await repo.importieren(mail);
    const liste = await repo.liste();
    expect(liste.map((m) => m.id)).toEqual([neu, alt]);
    expect(JSON.parse(liste[0].anhaenge)).toEqual(mail.anhaenge);

    await repo.setzeStatus(neu, "erledigt");
    await repo.setzeWichtig(neu, true);
    await repo.setzeGelesen(neu);
    const geladen = await repo.nachId(neu);
    expect(geladen?.status).toBe("erledigt");
    expect(geladen?.wichtig).toBe(true);
    expect(geladen?.gelesen).toBe(true);

    await repo.loeschen(neu);
    expect(await repo.nachId(neu)).toBeUndefined();
  });
});
