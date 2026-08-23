// „Durchsuchbares PDF" (5.2): legt den per OCR erkannten Text unsichtbar über die
// Original-Seiten – Auswahl/Suche funktioniert, das Erscheinungsbild bleibt unverändert.
// Die OCR-Boxen sind aufs GERENDERTE Bild normalisiert; die Rückrechnung in PDF-Punkte
// (Rotation, MediaBox-Versatz, CropBox) liefert der Renderer je Seite mit.
import { StandardFonts, degrees } from "pdf-lib";
import { laden, pruefeUnverschluesselt } from "./pdf";

export interface OcrZeile {
  text: string;
  konfidenz: number;
  /** Normalisierte Box (0–1) aufs Bild, Ursprung unten links (Vision-Konvention). */
  x: number;
  y: number;
  breite: number;
  hoehe: number;
}

export interface OcrSeite {
  zeilen: OcrZeile[];
  bildBreite: number;
  bildHoehe: number;
  /** /Rotate der Seite in Grad. */
  rotation: number;
  /** PDF-Punkte je Bildpixel. */
  punktProPixel: number;
  /** Bildpixel (Ursprung oben links) → PDF-User-Space. */
  zuPdfPunkt: (px: number, py: number) => { x: number; y: number };
}

/** Seite ohne Drehung/Versatz (Tests, einfache Bilder): Pixel → Punkt per Skalierung. */
export function ocrSeiteEinfach(
  zeilen: OcrZeile[],
  bildBreite: number,
  bildHoehe: number,
  punktProPixel: number,
): OcrSeite {
  return {
    zeilen,
    bildBreite,
    bildHoehe,
    rotation: 0,
    punktProPixel,
    zuPdfPunkt: (px, py) => ({ x: px * punktProPixel, y: (bildHoehe - py) * punktProPixel }),
  };
}

/** Nicht-WinAnsi-Zeichen ersetzen, damit die Standardschrift den Textlayer tragen kann. */
function winAnsiSicher(text: string): string {
  return text.replace(
    /[^\u0020-\u007e\u00a0-\u00ff\u20ac\u201e\u201c\u201a\u2018\u2019\u2013\u2014]/g,
    " ",
  );
}

/** Baut das durchsuchbare PDF: unsichtbarer Text (opacity 0) an den OCR-Positionen. */
export async function durchsuchbaresPdf(
  original: Uint8Array,
  seiten: OcrSeite[],
): Promise<Uint8Array> {
  const pdf = await laden(original);
  pruefeUnverschluesselt(pdf);
  const schrift = await pdf.embedFont(StandardFonts.Helvetica);
  const pdfSeiten = pdf.getPages();
  for (const [index, ocr] of seiten.entries()) {
    const seite = pdfSeiten[index];
    if (!seite) break;
    for (const zeile of ocr.zeilen) {
      const text = winAnsiSicher(zeile.text).trim();
      if (!text) continue;
      const hoehePx = zeile.hoehe * ocr.bildHoehe;
      const linksPx = zeile.x * ocr.bildBreite;
      // Vision: Ursprung unten links → Bildpixel (Ursprung oben links)
      const untenPx = (1 - zeile.y) * ocr.bildHoehe;
      // Grundlinie leicht über der Boxunterkante – der Punkt wird MIT der Seite gedreht
      const anker = ocr.zuPdfPunkt(linksPx, untenPx - hoehePx * 0.15);
      const groesse = Math.max(4, hoehePx * ocr.punktProPixel * 0.85);
      seite.drawText(text, {
        x: anker.x,
        y: anker.y,
        size: groesse,
        font: schrift,
        opacity: 0,
        // Textrichtung folgt der Seitendrehung (Bild-rechts = PDF-oben bei /Rotate 90)
        rotate: degrees(ocr.rotation),
      });
    }
  }
  return pdf.save();
}
