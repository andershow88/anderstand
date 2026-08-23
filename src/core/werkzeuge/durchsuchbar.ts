// „Durchsuchbares PDF" (5.2): legt den per OCR erkannten Text unsichtbar über die
// Original-Seiten – Auswahl/Suche funktioniert, das Erscheinungsbild bleibt unverändert.
import { PDFDocument, StandardFonts } from "pdf-lib";

export interface OcrZeile {
  text: string;
  konfidenz: number;
  /** Normalisierte Box (0–1), Ursprung unten links (Vision-Konvention = PDF-Konvention). */
  x: number;
  y: number;
  breite: number;
  hoehe: number;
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
  zeilenJeSeite: OcrZeile[][],
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(original, { ignoreEncryption: true });
  if (pdf.isEncrypted) {
    throw new Error(
      "Das PDF ist verschlüsselt – bitte zuerst mit dem Entschlüsseln-Werkzeug öffnen.",
    );
  }
  const schrift = await pdf.embedFont(StandardFonts.Helvetica);
  const seiten = pdf.getPages();
  for (const [index, zeilen] of zeilenJeSeite.entries()) {
    const seite = seiten[index];
    if (!seite) break;
    const { width, height } = seite.getSize();
    for (const zeile of zeilen) {
      const text = winAnsiSicher(zeile.text).trim();
      if (!text) continue;
      const boxHoehe = zeile.hoehe * height;
      const groesse = Math.max(4, boxHoehe * 0.85);
      seite.drawText(text, {
        x: zeile.x * width,
        y: zeile.y * height + boxHoehe * 0.15,
        size: groesse,
        font: schrift,
        opacity: 0,
      });
    }
  }
  return pdf.save();
}
