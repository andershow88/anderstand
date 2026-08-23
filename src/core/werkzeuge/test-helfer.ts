// Test-Helfer (nur für Vitest): Content-Stream der ersten Seite entpacken, um
// Textmatrix-Operatoren (Tm) zu prüfen – pdf-lib schreibt Content-Streams FlateDecode-komprimiert.
import { inflateSync } from "node:zlib";
import { PDFArray, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";

export async function contentStreamText(pdfBytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  const inhalt = doc.getPage(0).node.Contents();
  if (!inhalt) return "";
  const objekt = doc.context.lookup(inhalt);
  const streams =
    objekt instanceof PDFArray ? objekt.asArray().map((r) => doc.context.lookup(r)) : [objekt];
  return streams
    .map((s) => {
      if (!(s instanceof PDFRawStream)) return "";
      const roh = Buffer.from(s.contents);
      const filter = s.dict.get(PDFName.of("Filter"));
      return (filter ? inflateSync(roh) : roh).toString("latin1");
    })
    .join("\n");
}

/** Letzter Tm-Operator [a b c d e f] des Content-Streams der ersten Seite. */
export async function letzteTextMatrix(pdfBytes: Uint8Array): Promise<number[]> {
  const text = await contentStreamText(pdfBytes);
  const treffer = [
    ...text.matchAll(/([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) Tm/g),
  ];
  const letzter = treffer.at(-1);
  return letzter ? letzter.slice(1, 7).map(Number) : [];
}
