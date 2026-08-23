// Textextraktion (2.1): PDF (pdfjs), DOCX (mammoth), TXT/MD – Grenzen nach Merkuly
// (100 MB je Datei, max. 5000 PDF-Seiten); Dokumente werden nie persistiert.

import { pdfjsFehler, pdfjsLaden } from "./pdfjs-lader";

export const MAX_DATEI_BYTES = 100 * 1024 * 1024;
export const MAX_PDF_SEITEN = 5000;
/** Cap für den Prompt-Inhalt (Merkulys URL-Cap-Muster, für Dokumente großzügiger). */
export const MAX_DOKUMENT_ZEICHEN = 120_000;

export interface ExtraktionsErgebnis {
  text: string;
  zeichen: number;
  pdfSeiten: number | null;
  gekuerzt: boolean;
}

export type Dateityp = "pdf" | "docx" | "txt" | "md";

export function erkenneDateityp(dateiname: string): Dateityp | null {
  const endung = dateiname.toLowerCase().split(".").pop() ?? "";
  if (endung === "pdf") return "pdf";
  if (endung === "docx") return "docx";
  if (endung === "txt") return "txt";
  if (endung === "md" || endung === "markdown") return "md";
  return null;
}

function begrenze(
  text: string,
  pdfSeiten: number | null,
  maxZeichen = MAX_DOKUMENT_ZEICHEN,
): ExtraktionsErgebnis {
  const glatt = text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const gekuerzt = glatt.length > maxZeichen;
  return {
    text: gekuerzt ? `${glatt.slice(0, maxZeichen)}\n... (gekürzt)` : glatt,
    zeichen: glatt.length,
    pdfSeiten,
    gekuerzt,
  };
}

async function ausPdf(bytes: Uint8Array, maxZeichen?: number): Promise<ExtraktionsErgebnis> {
  const pdfjs = await pdfjsLaden();
  const ladeauftrag = pdfjs.getDocument({ data: bytes.slice(), useSystemFonts: true });
  let dokument: Awaited<typeof ladeauftrag.promise>;
  try {
    dokument = await ladeauftrag.promise;
  } catch (fehler) {
    throw pdfjsFehler(fehler);
  }
  try {
    if (dokument.numPages > MAX_PDF_SEITEN) {
      throw new Error(
        `Das Dokument ist zu groß. Aktuell werden maximal ${MAX_PDF_SEITEN} Seiten unterstützt — dieses PDF hat ${dokument.numPages} Seiten.`,
      );
    }
    const teile: string[] = [];
    for (let seite = 1; seite <= dokument.numPages; seite++) {
      const inhalt = await (await dokument.getPage(seite)).getTextContent();
      teile.push(inhalt.items.map((eintrag) => ("str" in eintrag ? eintrag.str : "")).join(" "));
    }
    return begrenze(teile.join("\n\n"), dokument.numPages, maxZeichen);
  } finally {
    await ladeauftrag.destroy();
  }
}

async function ausDocx(bytes: Uint8Array, maxZeichen?: number): Promise<ExtraktionsErgebnis> {
  const mammoth = await import("mammoth");
  const ergebnis = await mammoth.extractRawText({
    arrayBuffer: bytes.slice().buffer as ArrayBuffer,
  });
  return begrenze(ergebnis.value, null, maxZeichen);
}

export async function extrahiereText(
  dateiname: string,
  bytes: Uint8Array,
  maxZeichen = MAX_DOKUMENT_ZEICHEN,
): Promise<ExtraktionsErgebnis> {
  if (bytes.byteLength === 0) throw new Error("Die Datei ist leer.");
  if (bytes.byteLength > MAX_DATEI_BYTES) {
    throw new Error("Die Datei ist zu groß (maximal 100 MB).");
  }
  const typ = erkenneDateityp(dateiname);
  if (!typ) {
    throw new Error("Dateityp wird nicht unterstützt. Erlaubt: PDF, DOCX, TXT, MD.");
  }
  if (typ === "pdf") return ausPdf(bytes, maxZeichen);
  if (typ === "docx") return ausDocx(bytes, maxZeichen);
  return begrenze(new TextDecoder("utf-8").decode(bytes), null, maxZeichen);
}
