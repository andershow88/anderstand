import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { PromptsRepository } from "./prompts";

let repo: PromptsRepository;

beforeEach(() => {
  repo = new PromptsRepository(createDb(testDatenbank().proxy));
});

describe("PromptsRepository", () => {
  it("legt an, sortiert nach Kategorie und Name, aktualisiert und löscht", async () => {
    await repo.anlegen("Zusammenfassen", "Fasse {Text} zusammen.", "Texte");
    await repo.anlegen("Übersetzen", "Übersetze {Text} nach {Sprache}.", "Texte");
    await repo.anlegen("Brainstorm", "Ideen zu {Thema}", "");
    const alle = await repo.alle();
    expect(alle.map((p) => p.name)).toEqual(["Brainstorm", "Übersetzen", "Zusammenfassen"]);
    expect(alle[0].kategorie).toBe("Allgemein");
    await repo.aktualisieren(alle[0].id, { name: "Ideensammlung" });
    expect((await repo.alle()).some((p) => p.name === "Ideensammlung")).toBe(true);
    await repo.loeschen(alle[0].id);
    expect(await repo.alle()).toHaveLength(2);
  });
});
