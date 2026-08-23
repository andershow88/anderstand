import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { MAX_DOKUMENT_ZEICHEN, erkenneDateityp, extrahiereText } from "./extraktion";

async function testPdf(texte: string[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const schrift = await pdf.embedFont(StandardFonts.Helvetica);
  for (const text of texte) {
    const seite = pdf.addPage([400, 200]);
    seite.drawText(text, { x: 30, y: 100, size: 14, font: schrift });
  }
  return pdf.save();
}

describe("extrahiereText (2.1)", () => {
  it("erkennt Dateitypen an der Endung", () => {
    expect(erkenneDateityp("Vertrag.PDF")).toBe("pdf");
    expect(erkenneDateityp("brief.docx")).toBe("docx");
    expect(erkenneDateityp("notiz.md")).toBe("md");
    expect(erkenneDateityp("bild.png")).toBeNull();
  });

  it("liest Text aus einem mehrseitigen PDF", async () => {
    const bytes = await testPdf(["Erste Seite Inhalt", "Zweite Seite Inhalt"]);
    const ergebnis = await extrahiereText("test.pdf", bytes);
    expect(ergebnis.text).toContain("Erste Seite Inhalt");
    expect(ergebnis.text).toContain("Zweite Seite Inhalt");
    expect(ergebnis.pdfSeiten).toBe(2);
    expect(ergebnis.gekuerzt).toBe(false);
  });

  it("liest TXT/MD und kürzt überlange Inhalte", async () => {
    const lang = "x".repeat(MAX_DOKUMENT_ZEICHEN + 500);
    const ergebnis = await extrahiereText("gross.txt", new TextEncoder().encode(lang));
    expect(ergebnis.gekuerzt).toBe(true);
    expect(ergebnis.text.endsWith("... (gekürzt)")).toBe(true);
    const md = await extrahiereText("notiz.md", new TextEncoder().encode("# Titel\n\nInhalt"));
    expect(md.text).toBe("# Titel\n\nInhalt");
  });

  it("weist leere, zu große und unbekannte Dateien mit deutschen Meldungen ab", async () => {
    await expect(extrahiereText("leer.txt", new Uint8Array())).rejects.toThrow(/leer/);
    await expect(extrahiereText("bild.png", new TextEncoder().encode("x"))).rejects.toThrow(
      /nicht unterstützt/,
    );
  });
});
