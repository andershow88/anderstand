// PDF-Seiten als PNG rendern (pdfjs + Canvas) – Grundlage für PDF→Bilder und OCR (5.1/5.2).
// Läuft nur im Webview (braucht Canvas), deshalb unter lib/ statt core/.

export interface SeitenBild {
  seite: number;
  bytes: Uint8Array;
  breite: number;
  hoehe: number;
}

/** Rendert die angegebenen Seiten (1-basiert; leer = alle) als PNG mit gegebener Skalierung. */
export async function pdfSeitenAlsPng(
  bytes: Uint8Array,
  seiten: number[] | null = null,
  skalierung = 2,
): Promise<SeitenBild[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const dokument = await pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true }).promise;
  try {
    const nummern = seiten ?? Array.from({ length: dokument.numPages }, (_, i) => i + 1);
    const bilder: SeitenBild[] = [];
    for (const nummer of nummern) {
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
      bilder.push({
        seite: nummer,
        bytes: new Uint8Array(await blob.arrayBuffer()),
        breite: canvas.width,
        hoehe: canvas.height,
      });
    }
    return bilder;
  } finally {
    await dokument.cleanup();
  }
}
