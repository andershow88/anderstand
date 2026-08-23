// PDF-Seiten als PNG rendern (pdfjs + Canvas) – Grundlage für PDF→Bilder und OCR (5.1/5.2).
// Läuft nur im Webview (braucht Canvas), deshalb unter lib/ statt core/. Je Seite kommt die
// Rückrechnung Pixel→PDF-Punkt mit, damit ein OCR-Textlayer auch bei gedrehten Seiten,
// MediaBox-Versatz und CropBox exakt sitzt.
import { pdfjsFehler, pdfjsLaden } from "@/core/dokumente/pdfjs-lader";
import { MAX_DATEI_BYTES, MAX_PDF_SEITEN } from "@/core/dokumente/extraktion";

export interface SeitenBild {
  seite: number;
  bytes: Uint8Array;
  breite: number;
  hoehe: number;
  /** /Rotate der Seite in Grad (0/90/180/270). */
  rotation: number;
  /** PDF-Punkte je Bildpixel (uniform). */
  punktProPixel: number;
  /** Bildpixel (Ursprung oben links) → PDF-User-Space-Punkt. */
  zuPdfPunkt: (px: number, py: number) => { x: number; y: number };
}

/**
 * Rendert Seiten nacheinander und übergibt jede sofort an `jeSeite` – so liegt nie mehr
 * als ein Bild im Speicher (200-seitige Scans!). `seiten` leer/null = alle.
 */
export async function pdfSeitenVerarbeiten(
  bytes: Uint8Array,
  seiten: number[] | null,
  skalierung: number,
  jeSeite: (bild: SeitenBild, index: number, gesamt: number) => Promise<void>,
): Promise<void> {
  if (bytes.byteLength > MAX_DATEI_BYTES) {
    throw new Error("Die Datei ist zu groß (maximal 100 MB).");
  }
  const pdfjs = await pdfjsLaden();
  let dokument: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
  try {
    dokument = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
  } catch (fehler) {
    throw pdfjsFehler(fehler);
  }
  try {
    if (dokument.numPages > MAX_PDF_SEITEN) {
      throw new Error(
        `Das Dokument ist zu groß. Aktuell werden maximal ${MAX_PDF_SEITEN} Seiten unterstützt — dieses PDF hat ${dokument.numPages} Seiten.`,
      );
    }
    const nummern =
      seiten && seiten.length > 0
        ? seiten
        : Array.from({ length: dokument.numPages }, (_, i) => i + 1);
    for (const [index, nummer] of nummern.entries()) {
      if (nummer < 1 || nummer > dokument.numPages) {
        throw new Error(`Seite ${nummer} gibt es nicht (1–${dokument.numPages}).`);
      }
      const seite = await dokument.getPage(nummer);
      const ansicht = seite.getViewport({ scale: skalierung });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(ansicht.width);
      canvas.height = Math.ceil(ansicht.height);
      const kontext = canvas.getContext("2d");
      if (!kontext) throw new Error("Canvas steht nicht zur Verfügung.");
      await seite.render({ canvas, canvasContext: kontext, viewport: ansicht }).promise;
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
      if (!blob) throw new Error("Seite konnte nicht gerendert werden.");
      await jeSeite(
        {
          seite: nummer,
          bytes: new Uint8Array(await blob.arrayBuffer()),
          breite: canvas.width,
          hoehe: canvas.height,
          rotation: ((ansicht.rotation % 360) + 360) % 360,
          punktProPixel: 1 / skalierung,
          zuPdfPunkt: (px, py) => {
            const [x, y] = ansicht.convertToPdfPoint(px, py);
            return { x, y };
          },
        },
        index,
        nummern.length,
      );
      // Canvas-Speicher sofort freigeben
      canvas.width = 0;
      canvas.height = 0;
      seite.cleanup();
    }
  } finally {
    await dokument.cleanup();
  }
}

/** Rendert die angegebenen Seiten (1-basiert; leer = alle) als PNG – alle im Speicher. */
export async function pdfSeitenAlsPng(
  bytes: Uint8Array,
  seiten: number[] | null = null,
  skalierung = 2,
): Promise<SeitenBild[]> {
  const bilder: SeitenBild[] = [];
  await pdfSeitenVerarbeiten(bytes, seiten, skalierung, async (bild) => {
    bilder.push(bild);
  });
  return bilder;
}
