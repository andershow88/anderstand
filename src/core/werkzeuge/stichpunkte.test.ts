import { describe, expect, it } from "vitest";
import {
  STICHPUNKTE_MAX_ZEICHEN,
  STICHPUNKTE_STANDARD_ANWEISUNG,
  stichpunkteAnfrage,
} from "./stichpunkte";

describe("stichpunkteAnfrage", () => {
  it("nutzt die Standard-Anweisung und hängt den Dokumenttext an", () => {
    const text = "Inhalt ".repeat(20);
    const prompt = stichpunkteAnfrage(text);
    expect(prompt.startsWith(STICHPUNKTE_STANDARD_ANWEISUNG)).toBe(true);
    expect(prompt).toContain("--- Dokument-Inhalt ---");
    expect(prompt).toContain("Inhalt");
  });

  it("übernimmt eine eigene Anweisung und deckelt lange Texte auf 18000 Zeichen", () => {
    const lang = "x".repeat(STICHPUNKTE_MAX_ZEICHEN + 500);
    const prompt = stichpunkteAnfrage(lang, "Extrahiere alle Fristen als Tabelle.");
    expect(prompt.startsWith("Extrahiere alle Fristen als Tabelle.")).toBe(true);
    expect(prompt).toContain("... (gekürzt)");
  });

  it("weist Scans (zu wenig Text) mit OCR-Hinweis ab", () => {
    expect(() => stichpunkteAnfrage("kurz")).toThrow(/OCR/);
  });
});
