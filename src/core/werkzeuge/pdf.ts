// PDF-Basiswerkzeuge (5.1) auf pdf-lib: zusammenführen, aufteilen, Seiten ordnen,
// Info lesen, Metadaten entfernen, Bilder→PDF, Wasserzeichen. Alles rein (Bytes→Bytes).
import { PDFDict, PDFDocument, PDFName, StandardFonts, degrees, rgb } from "pdf-lib";

export interface PdfInfo {
  seiten: number;
  titel: string | null;
  autor: string | null;
  betreff: string | null;
  ersteller: string | null;
  produzent: string | null;
  erstelltAm: Date | null;
  geaendertAm: Date | null;
}

export async function laden(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    // ignoreEncryption: Info/Bearbeitung verschlüsselter PDFs lehnen wir gezielt ab
    // updateMetadata: false – pdf-lib trägt sich sonst schon beim Laden als Producer ein
    return await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    throw new Error("Die Datei ist kein lesbares PDF.");
  }
}

export function pruefeUnverschluesselt(pdf: PDFDocument): void {
  if (pdf.isEncrypted) {
    throw new Error(
      "Das PDF ist verschlüsselt – bitte zuerst mit dem Entschlüsseln-Werkzeug öffnen.",
    );
  }
}

/** Seitenausdruck wie „1-3,5,8" in 1-basierte Seitennummern übersetzen (dedupliziert nicht). */
export function seitenAusdruckParsen(ausdruck: string, seitenGesamt: number): number[] {
  const seiten: number[] = [];
  for (const teil of ausdruck.split(",")) {
    const t = teil.trim();
    if (!t) continue;
    const bereich = /^(\d+)\s*-\s*(\d+)$/.exec(t);
    if (bereich) {
      const von = Number(bereich[1]);
      const bis = Number(bereich[2]);
      if (von < 1 || bis > seitenGesamt || von > bis) {
        throw new Error(`Ungültiger Seitenbereich „${t}" (1–${seitenGesamt}).`);
      }
      for (let s = von; s <= bis; s++) seiten.push(s);
      continue;
    }
    const einzeln = Number(t);
    if (!Number.isInteger(einzeln) || einzeln < 1 || einzeln > seitenGesamt) {
      throw new Error(`Ungültige Seitenangabe „${t}" (1–${seitenGesamt}).`);
    }
    seiten.push(einzeln);
  }
  if (seiten.length === 0) throw new Error("Keine Seiten angegeben.");
  return seiten;
}

export async function pdfZusammenfuehren(dateien: Uint8Array[]): Promise<Uint8Array> {
  if (dateien.length < 2) throw new Error("Mindestens zwei PDFs auswählen.");
  const ziel = await PDFDocument.create();
  for (const bytes of dateien) {
    const quelle = await laden(bytes);
    pruefeUnverschluesselt(quelle);
    const seiten = await ziel.copyPages(quelle, quelle.getPageIndices());
    for (const seite of seiten) ziel.addPage(seite);
  }
  return ziel.save();
}

/** Extrahiert die angegebenen Seiten (Ausdruck wie „1-3,5") in ein neues PDF. */
export async function pdfSeitenExtrahieren(
  bytes: Uint8Array,
  ausdruck: string,
): Promise<Uint8Array> {
  const quelle = await laden(bytes);
  pruefeUnverschluesselt(quelle);
  const seiten = seitenAusdruckParsen(ausdruck, quelle.getPageCount());
  const ziel = await PDFDocument.create();
  const kopien = await ziel.copyPages(
    quelle,
    seiten.map((s) => s - 1),
  );
  for (const seite of kopien) ziel.addPage(seite);
  return ziel.save();
}

/** Teilt das PDF in Einzelseiten-PDFs auf. */
export async function pdfAufteilen(
  bytes: Uint8Array,
): Promise<{ seite: number; bytes: Uint8Array }[]> {
  const quelle = await laden(bytes);
  pruefeUnverschluesselt(quelle);
  const ergebnis: { seite: number; bytes: Uint8Array }[] = [];
  for (const index of quelle.getPageIndices()) {
    const ziel = await PDFDocument.create();
    const [seite] = await ziel.copyPages(quelle, [index]);
    ziel.addPage(seite);
    ergebnis.push({ seite: index + 1, bytes: await ziel.save() });
  }
  return ergebnis;
}

/** Ordnet die Seiten neu (1-basierte Reihenfolge; fehlende Seiten werden entfernt). */
export async function pdfSeitenNeuOrdnen(bytes: Uint8Array, ausdruck: string): Promise<Uint8Array> {
  return pdfSeitenExtrahieren(bytes, ausdruck);
}

export async function pdfInfo(bytes: Uint8Array): Promise<PdfInfo> {
  const pdf = await laden(bytes);
  pruefeUnverschluesselt(pdf); // pdf-lib entschlüsselt nichts – die Felder wären Müll
  const lies = (fn: () => string | undefined): string | null => {
    try {
      return fn()?.trim() || null;
    } catch {
      return null;
    }
  };
  const liesDatum = (fn: () => Date | undefined): Date | null => {
    try {
      return fn() ?? null;
    } catch {
      return null;
    }
  };
  return {
    seiten: pdf.getPageCount(),
    titel: lies(() => pdf.getTitle()),
    autor: lies(() => pdf.getAuthor()),
    betreff: lies(() => pdf.getSubject()),
    ersteller: lies(() => pdf.getCreator()),
    produzent: lies(() => pdf.getProducer()),
    erstelltAm: liesDatum(() => pdf.getCreationDate()),
    geaendertAm: liesDatum(() => pdf.getModificationDate()),
  };
}

/** Entfernt die Dokument-Metadaten (Titel, Autor, XMP bleibt außen vor – pdf-lib-Info-Dict). */
export async function pdfMetadatenEntfernen(bytes: Uint8Array): Promise<Uint8Array> {
  // updateMetadata: false – pdf-lib trägt sich sonst schon beim Laden als Producer ein
  let pdf: PDFDocument;
  try {
    pdf = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    throw new Error("Die Datei ist kein lesbares PDF.");
  }
  pruefeUnverschluesselt(pdf);
  // Info-Dictionary-Schlüssel wirklich entfernen (nicht nur leeren) …
  const infoRef = pdf.context.trailerInfo.Info;
  const info = infoRef ? pdf.context.lookup(infoRef) : undefined;
  for (const schluessel of [
    "Title",
    "Author",
    "Subject",
    "Keywords",
    "Creator",
    "Producer",
    "CreationDate",
    "ModDate",
  ]) {
    if (info instanceof PDFDict) info.delete(PDFName.of(schluessel));
  }
  // … und den XMP-Metadatenstrom aus dem Katalog, der dieselben Angaben trägt
  pdf.catalog.delete(PDFName.of("Metadata"));
  return pdf.save();
}

/** Baut aus PNG/JPEG-Bildern ein PDF (eine Seite je Bild, Seitengröße = Bildgröße in pt). */
export async function bilderZuPdf(
  bilder: { name: string; bytes: Uint8Array }[],
): Promise<Uint8Array> {
  if (bilder.length === 0) throw new Error("Keine Bilder ausgewählt.");
  const pdf = await PDFDocument.create();
  for (const bild of bilder) {
    const istPng = /\.png$/i.test(bild.name) || (bild.bytes[0] === 0x89 && bild.bytes[1] === 0x50);
    const eingebettet = istPng
      ? await pdf.embedPng(bild.bytes).catch(() => null)
      : await pdf.embedJpg(bild.bytes).catch(() => null);
    if (!eingebettet) {
      throw new Error(`„${bild.name}" ist kein lesbares PNG/JPEG.`);
    }
    const seite = pdf.addPage([eingebettet.width, eingebettet.height]);
    seite.drawImage(eingebettet, {
      x: 0,
      y: 0,
      width: eingebettet.width,
      height: eingebettet.height,
    });
  }
  return pdf.save();
}

export interface WasserzeichenOptionen {
  /** diagonal (Standard) oder horizontal – wie die Referenz. */
  variante?: "diagonal" | "horizontal";
  /** Farbe als #RRGGBB; Standard Rot #C0392B (Referenz). */
  farbe?: string;
}

/** #RRGGBB (mit/ohne #) in RGB 0–1; Parse-Fehler fällt lautlos auf Rot zurück (Referenz). */
export function farbeParsen(wert?: string): { r: number; g: number; b: number } {
  const standard = { r: 192 / 255, g: 57 / 255, b: 43 / 255 };
  if (!wert) return standard;
  const treffer = /^#?([0-9a-f]{6})$/i.exec(wert.trim());
  if (!treffer) return standard;
  const zahl = parseInt(treffer[1], 16);
  return { r: ((zahl >> 16) & 255) / 255, g: ((zahl >> 8) & 255) / 255, b: (zahl & 255) / 255 };
}

/** Legt einen halbtransparenten Text über jede Seite (Merkuly: Bold 64, Alpha 60/255, −35°). */
export async function pdfWasserzeichen(
  bytes: Uint8Array,
  text: string,
  optionen: WasserzeichenOptionen = {},
): Promise<Uint8Array> {
  const inhalt = text.trim().slice(0, 80) || "VERTRAULICH";
  const pdf = await laden(bytes);
  pruefeUnverschluesselt(pdf);
  const schrift = await pdf.embedFont(StandardFonts.HelveticaBold);
  const farbe = farbeParsen(optionen.farbe);
  const diagonal = optionen.variante !== "horizontal";
  const groesse = 64;
  for (const seite of pdf.getPages()) {
    // MediaBox-Ursprung und Seitendrehung berücksichtigen: Mitte im User-Space, Winkel
    // relativ zur DARGESTELLTEN Seite (bei /Rotate 90 muss der Text mitdrehen)
    const box = seite.getMediaBox();
    const drehung = seite.getRotation().angle;
    const textBreite = schrift.widthOfTextAtSize(inhalt, groesse);
    const winkel = (diagonal ? -35 : 0) + drehung;
    const rad = (winkel * Math.PI) / 180;
    const mitteX = box.x + box.width / 2;
    const mitteY = box.y + box.height / 2;
    // pdf-lib rotiert um den Textanker: Anker = Mitte minus halbe Textbreite entlang der
    // Grundlinie, minus vertikaler Versatz entlang der (gedrehten) Hochachse
    const x = mitteX - (textBreite / 2) * Math.cos(rad) + (groesse / 3) * Math.sin(rad);
    const y = mitteY - (textBreite / 2) * Math.sin(rad) - (groesse / 3) * Math.cos(rad);
    seite.drawText(inhalt, {
      x,
      y,
      size: groesse,
      font: schrift,
      color: rgb(farbe.r, farbe.g, farbe.b),
      opacity: 60 / 255,
      rotate: degrees(winkel),
    });
  }
  return pdf.save();
}

/** Dreht die angegebenen Seiten (Ausdruck oder „alle") um 90/180/270 Grad im Uhrzeigersinn. */
export async function pdfSeitenRotieren(
  bytes: Uint8Array,
  grad: 90 | 180 | 270,
  ausdruck: string,
): Promise<Uint8Array> {
  const pdf = await laden(bytes);
  pruefeUnverschluesselt(pdf);
  const alle = pdf.getPages();
  const nummern =
    ausdruck.trim().toLowerCase() === "alle"
      ? alle.map((_, i) => i + 1)
      : seitenAusdruckParsen(ausdruck, alle.length);
  for (const nummer of new Set(nummern)) {
    const seite = alle[nummer - 1];
    seite.setRotation(degrees((((seite.getRotation().angle + grad) % 360) + 360) % 360));
  }
  return pdf.save();
}

/** Entfernt die angegebenen Seiten (mindestens eine muss übrig bleiben). */
export async function pdfSeitenLoeschen(bytes: Uint8Array, ausdruck: string): Promise<Uint8Array> {
  const pdf = await laden(bytes);
  pruefeUnverschluesselt(pdf);
  const gesamt = pdf.getPageCount();
  const loeschen = new Set(seitenAusdruckParsen(ausdruck, gesamt));
  if (loeschen.size >= gesamt) {
    throw new Error("Es muss mindestens eine Seite übrig bleiben.");
  }
  const behalten = Array.from({ length: gesamt }, (_, i) => i + 1).filter((s) => !loeschen.has(s));
  return pdfSeitenExtrahieren(bytes, behalten.join(","));
}
