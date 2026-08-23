import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import { durchsuchbaresPdf, ocrSeiteEinfach, type OcrSeite } from "./durchsuchbar";
import { letzteTextMatrix } from "./test-helfer";

async function scanPdf(seiten: number, rotation = 0): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < seiten; i++) {
    const s = pdf.addPage([595, 842]);
    if (rotation) s.setRotation(degrees(rotation));
  }
  return pdf.save();
}

const textMatrix = letzteTextMatrix;

const zeile = { text: "Rechnung Nr. 4711", konfidenz: 1, x: 0.1, y: 0.8, breite: 0.5, hoehe: 0.03 };

describe("durchsuchbaresPdf", () => {
  it("legt den OCR-Text unsichtbar über die Seiten (Seitenzahl bleibt)", async () => {
    // Bild 2× gerendert: 1190×1684 px, 0.5 pt je Pixel
    const seite = ocrSeiteEinfach([zeile], 1190, 1684, 0.5);
    const ergebnis = await durchsuchbaresPdf(await scanPdf(2), [
      seite,
      ocrSeiteEinfach([], 1, 1, 1),
    ]);
    const doc = await PDFDocument.load(ergebnis);
    expect(doc.getPageCount()).toBe(2);
    expect(ergebnis.length).toBeGreaterThan((await scanPdf(2)).length);
  });

  it("nutzt die Seiten-Transformation: Anker landet an der umgerechneten Position", async () => {
    const seite = ocrSeiteEinfach([zeile], 1190, 1684, 0.5);
    const ergebnis = await durchsuchbaresPdf(await scanPdf(1), [seite]);
    const tm = await textMatrix(ergebnis);
    // x = 0.1 * 1190 px * 0.5 = 59.5 pt; y: unten bei 0.8 → (1-0.8)*1684 = 336.8 px von oben,
    // minus 15 % der Boxhöhe (50.5 px) = 329.2 px → (1684-329.2)*0.5 = 677.4 pt
    expect(tm[4]).toBeCloseTo(59.5, 0);
    expect(tm[5]).toBeCloseTo(677.4, 0);
  });

  it("dreht den Text mit der Seite (/Rotate 90) und nutzt zuPdfPunkt der gedrehten Ansicht", async () => {
    // Gedrehte Ansicht: Bild ist querformatig (1684×1190); Bild-rechts = PDF-oben
    const gedreht: OcrSeite = {
      zeilen: [zeile],
      bildBreite: 1684,
      bildHoehe: 1190,
      rotation: 90,
      punktProPixel: 0.5,
      // Rotation 90 (im Uhrzeigersinn dargestellt): Bildpixel (px, py) → PDF (py*ppp, px*ppp)
      zuPdfPunkt: (px, py) => ({ x: py * 0.5, y: px * 0.5 }),
    };
    const ergebnis = await durchsuchbaresPdf(await scanPdf(1, 90), [gedreht]);
    const tm = await textMatrix(ergebnis);
    // Rotationsmatrix für 90°: [0 1 -1 0]
    expect(tm[0]).toBeCloseTo(0, 5);
    expect(tm[1]).toBeCloseTo(1, 5);
    expect(tm[2]).toBeCloseTo(-1, 5);
    // Anker aus der Transformation: y = px*0.5 = 0.1*1684*0.5 = 84.2
    expect(tm[5]).toBeCloseTo(84.2, 0);
  });

  it("übersteht Emoji/Nicht-WinAnsi-Zeichen und überzählige Seitenlisten", async () => {
    const z = { text: "Preis 💶 12 €", konfidenz: 1, x: 0, y: 0, breite: 1, hoehe: 0.05 };
    const s = ocrSeiteEinfach([z], 100, 100, 1);
    const ergebnis = await durchsuchbaresPdf(await scanPdf(1), [s, s]);
    expect((await PDFDocument.load(ergebnis)).getPageCount()).toBe(1);
  });
});
