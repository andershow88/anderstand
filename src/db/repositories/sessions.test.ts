import { beforeEach, describe, expect, it } from "vitest";
import { createDb } from "../client";
import { testDatenbank } from "../testing/node-sqlite-proxy";
import { SessionsRepository, ftsAnfrage, kuerzeTitel } from "./sessions";
import { DatabaseSync } from "node:sqlite";

let repo: SessionsRepository;
let db: DatabaseSync;
let zeit: Date;

beforeEach(() => {
  zeit = new Date("2026-08-23T10:00:00.000Z");
  const t = testDatenbank();
  db = t.db;
  db.exec("PRAGMA foreign_keys=ON");
  repo = new SessionsRepository(createDb(t.proxy), () => zeit);
});

describe("SessionsRepository", () => {
  it("legt Sessions an, sortiert die Liste nach letzter Aktivität und pflegt Titel", async () => {
    const a = await repo.erstellen("chat", "Erste Frage an Bütti");
    zeit = new Date("2026-08-23T11:00:00.000Z");
    const b = await repo.erstellen("chat", "  \nZweite Frage\nmit Details");
    const liste = await repo.liste("chat");
    expect(liste.map((s) => s.id)).toEqual([b, a]);
    expect(liste[0].titel).toBe("Zweite Frage");
  });

  it("hängt Nachrichten an, zieht aktualisiert_am nach und liest sie in Reihenfolge", async () => {
    const id = await repo.erstellen("chat", "Test");
    await repo.nachrichtAnhaengen(id, { rolle: "user", inhalt: "Hallo" });
    zeit = new Date("2026-08-23T12:00:00.000Z");
    await repo.nachrichtAnhaengen(id, {
      rolle: "assistant",
      inhalt: "Hi!",
      modell: "gpt-test",
      provider: "openai",
      tokensEingabe: 5,
      tokensAusgabe: 3,
      preisUsd: 0.0001,
    });
    const nachrichten = await repo.nachrichten(id);
    expect(nachrichten.map((n) => n.rolle)).toEqual(["user", "assistant"]);
    expect(nachrichten[1]).toMatchObject({ modell: "gpt-test", tokensAusgabe: 3 });
    expect((await repo.nachId(id))?.aktualisiertAm.toISOString()).toBe("2026-08-23T12:00:00.000Z");
  });

  it("liefert die Anhangspfade einer Session zum Aufräumen der Dateien", async () => {
    const id = await repo.erstellen("chat", "Mit Anhang");
    const nachrichtId = await repo.nachrichtAnhaengen(id, { rolle: "user", inhalt: "Bild" });
    await repo.anhangSpeichern(nachrichtId, {
      dateiname: "foto.png",
      mime: "image/png",
      groesseBytes: 3,
      pfad: "files/2026/08/foto.png",
    });
    const fremd = await repo.erstellen("chat", "Ohne Anhang");
    expect(await repo.anhangPfade(id)).toEqual(["files/2026/08/foto.png"]);
    expect(await repo.anhangPfade(fremd)).toEqual([]);
  });

  it("löscht Sessions samt Nachrichten und Anhängen (CASCADE)", async () => {
    const id = await repo.erstellen("chat", "Weg damit");
    const nachrichtId = await repo.nachrichtAnhaengen(id, { rolle: "user", inhalt: "Inhalt" });
    await repo.anhangSpeichern(nachrichtId, {
      dateiname: "bild.png",
      mime: "image/png",
      groesseBytes: 123,
      pfad: "files/bild.png",
    });
    await repo.loeschen(id);
    expect(db.prepare("SELECT COUNT(*) n FROM messages").get()?.n).toBe(0);
    expect(db.prepare("SELECT COUNT(*) n FROM attachments").get()?.n).toBe(0);
    expect(db.prepare("SELECT COUNT(*) n FROM messages_fts").get()?.n).toBe(0);
  });

  it("findet Inhalte per Volltextsuche mit Präfix und Umlauten, je Session ein Treffer", async () => {
    const a = await repo.erstellen("chat", "Reise");
    await repo.nachrichtAnhaengen(a, {
      rolle: "user",
      inhalt: "Wie plane ich eine Übernachtung in München?",
    });
    await repo.nachrichtAnhaengen(a, { rolle: "assistant", inhalt: "München hat viele Hotels." });
    const b = await repo.erstellen("witz", "Witzig");
    await repo.nachrichtAnhaengen(b, { rolle: "assistant", inhalt: "Ein Witz über Muenchen." });

    // remove_diacritics faltet ü→u: „munch" findet „München" (nicht aber „Muenchen")
    const treffer = await repo.suche("munch");
    expect(treffer.map((t) => t.sessionId)).toEqual([a]);
    expect(treffer[0].ausschnitt).toContain("»");
    expect((await repo.suche("muench")).map((t) => t.sessionId)).toEqual([b]);
    // zwei Treffer in derselben Session → nur der beste wird gezeigt
    expect((await repo.suche("münchen")).map((t) => t.sessionId)).toEqual([a]);

    expect(await repo.suche("   ")).toEqual([]);
    expect(await repo.suche("nichtvorhanden")).toEqual([]);
  });

  it("überlebt FTS5-Sonderzeichen in der Suche", async () => {
    const id = await repo.erstellen("chat", "Sonderzeichen");
    await repo.nachrichtAnhaengen(id, { rolle: "user", inhalt: 'AND OR NOT (klammern) "zitat"' });
    await expect(repo.suche('AND "zitat*" NOT')).resolves.toBeDefined();
    const treffer = await repo.suche("klammern");
    expect(treffer).toHaveLength(1);
  });
});

describe("Hilfsfunktionen", () => {
  it("kürzt Titel auf 60 Zeichen und fällt auf Standard zurück", () => {
    expect(kuerzeTitel("")).toBe("Neuer Verlauf");
    expect(kuerzeTitel("kurz")).toBe("kurz");
    const lang = "x".repeat(80);
    expect(kuerzeTitel(lang)).toHaveLength(60);
    expect(kuerzeTitel(lang).endsWith("…")).toBe(true);
  });

  it("zerteilt beim Kürzen keine Surrogatpaare (Tauri-IPC lehnt kaputte Strings ab)", () => {
    // Emoji genau an der Schnittkante (Position 58/59): astrale Zeichen sind 2 UTF-16-Einheiten
    const titel = kuerzeTitel(`${"a".repeat(58)}😀 und noch viel mehr Text dahinter`);
    // encodeURIComponent wirft URIError bei einsamen Surrogaten (Ersatz für isWellFormed, lib < es2024)
    expect(() => encodeURIComponent(titel)).not.toThrow();
    expect(titel.endsWith("…")).toBe(true);
    expect(JSON.stringify(titel).includes("\\ud")).toBe(false);
  });

  it("baut sichere FTS-Anfragen", () => {
    expect(ftsAnfrage("hallo welt")).toBe('"hallo"* "welt"*');
    expect(ftsAnfrage('böse"anfrage')).toBe('"böseanfrage"*');
    expect(ftsAnfrage("  ")).toBeNull();
  });
});
