import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { durchsuchbaresPdf } from "./durchsuchbar";

async function scanPdf(seiten: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < seiten; i++) pdf.addPage([595, 842]);
  return pdf.save();
}

describe("durchsuchbaresPdf", () => {
  it("legt den OCR-Text unsichtbar über die Seiten (Seitenzahl bleibt)", async () => {
    const zeile = {
      text: "Rechnung Nr. 4711",
      konfidenz: 1,
      x: 0.1,
      y: 0.8,
      breite: 0.5,
      hoehe: 0.03,
    };
    const ergebnis = await durchsuchbaresPdf(await scanPdf(2), [[zeile], []]);
    const doc = await PDFDocument.load(ergebnis);
    expect(doc.getPageCount()).toBe(2);
    // Der Text steht im Content-Stream (unsichtbar, aber vorhanden)
    expect(ergebnis.length).toBeGreaterThan((await scanPdf(2)).length);
  });

  it("übersteht Emoji/Nicht-WinAnsi-Zeichen und überzählige Seitenlisten", async () => {
    const zeile = { text: "Preis 💶 12 €", konfidenz: 1, x: 0, y: 0, breite: 1, hoehe: 0.05 };
    const ergebnis = await durchsuchbaresPdf(await scanPdf(1), [[zeile], [zeile]]);
    expect((await PDFDocument.load(ergebnis)).getPageCount()).toBe(1);
  });
});
