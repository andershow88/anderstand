import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import {
  bilderZuPdf,
  farbeParsen,
  pdfSeitenLoeschen,
  pdfSeitenRotieren,
  pdfAufteilen,
  pdfInfo,
  pdfMetadatenEntfernen,
  pdfSeitenExtrahieren,
  pdfWasserzeichen,
  pdfZusammenfuehren,
  seitenAusdruckParsen,
} from "./pdf";
import { letzteTextMatrix } from "./test-helfer";

async function testPdf(seiten: number, titel?: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < seiten; i++) pdf.addPage([595, 842]);
  if (titel) {
    pdf.setTitle(titel);
    pdf.setAuthor("Testautor");
  }
  return pdf.save();
}

// Kleinstes gültiges 1×1-PNG (transparent)
const MINI_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);

describe("seitenAusdruckParsen", () => {
  it("versteht Bereiche und Einzelseiten und validiert Grenzen", () => {
    expect(seitenAusdruckParsen("1-3,5", 6)).toEqual([1, 2, 3, 5]);
    expect(seitenAusdruckParsen("3,1", 3)).toEqual([3, 1]);
    expect(() => seitenAusdruckParsen("0-2", 5)).toThrow(/Ungültig/);
    expect(() => seitenAusdruckParsen("7", 5)).toThrow(/Ungültig/);
    expect(() => seitenAusdruckParsen("", 5)).toThrow(/Keine Seiten/);
  });
});

describe("PDF-Basiswerkzeuge", () => {
  it("führt PDFs zusammen und teilt sie wieder auf", async () => {
    const zusammen = await pdfZusammenfuehren([await testPdf(2), await testPdf(3)]);
    expect((await pdfInfo(zusammen)).seiten).toBe(5);
    const teile = await pdfAufteilen(zusammen);
    expect(teile).toHaveLength(5);
    expect((await pdfInfo(teile[0].bytes)).seiten).toBe(1);
    await expect(pdfZusammenfuehren([await testPdf(1)])).rejects.toThrow(/zwei PDFs/);
  });

  it("extrahiert und ordnet Seiten nach Ausdruck", async () => {
    const quelle = await testPdf(4);
    const extrakt = await pdfSeitenExtrahieren(quelle, "4,2");
    expect((await pdfInfo(extrakt)).seiten).toBe(2);
  });

  it("liest Infos und entfernt Metadaten", async () => {
    const quelle = await testPdf(1, "Geheimer Titel");
    const info = await pdfInfo(quelle);
    expect(info.titel).toBe("Geheimer Titel");
    expect(info.autor).toBe("Testautor");
    const bereinigt = await pdfMetadatenEntfernen(quelle);
    const nachher = await pdfInfo(bereinigt);
    expect(nachher.titel).toBeNull();
    expect(nachher.autor).toBeNull();
    expect(nachher.produzent).toBeNull(); // pdf-lib darf sich nicht selbst eintragen
    expect(nachher.geaendertAm).toBeNull();
    expect(nachher.seiten).toBe(1);
  });

  it("baut aus Bildern ein PDF und lehnt Müll ab", async () => {
    const pdf = await bilderZuPdf([{ name: "punkt.png", bytes: MINI_PNG }]);
    expect((await pdfInfo(pdf)).seiten).toBe(1);
    await expect(
      bilderZuPdf([{ name: "kaputt.png", bytes: new Uint8Array([1, 2, 3]) }]),
    ).rejects.toThrow(/kein lesbares PNG/);
    await expect(bilderZuPdf([])).rejects.toThrow(/Keine Bilder/);
  });

  it("legt Wasserzeichen über alle Seiten, ohne die Seitenzahl zu ändern", async () => {
    const markiert = await pdfWasserzeichen(await testPdf(3), "VERTRAULICH");
    expect((await pdfInfo(markiert)).seiten).toBe(3);
    // Gedrehte Seite mit MediaBox-Versatz: der Text folgt der Drehung (90°) – Matrix [0 1 -1 0]
    const gedreht = await PDFDocument.create();
    const seite = gedreht.addPage([595, 842]);
    seite.setMediaBox(100, 200, 595, 842);
    seite.setRotation(degrees(90));
    const gedrehtMarkiert = await pdfWasserzeichen(await gedreht.save(), "X", {
      variante: "horizontal",
    });
    const tm = await letzteTextMatrix(gedrehtMarkiert);
    expect(tm).toHaveLength(6);
    expect(tm[0]).toBeCloseTo(0, 5);
    expect(tm[1]).toBeCloseTo(1, 5);
    // Anker liegt innerhalb der versetzten MediaBox (x ≥ 100, y ≥ 200)
    expect(tm[4]).toBeGreaterThan(100);
    expect(tm[5]).toBeGreaterThan(200);
    // Leerer Text fällt wie die Referenz auf VERTRAULICH zurück
    expect((await pdfInfo(await pdfWasserzeichen(await testPdf(1), "  "))).seiten).toBe(1);
  });

  it("rotiert Seiten additiv und löscht Seiten mit Restpflicht", async () => {
    const quelle = await testPdf(3);
    const gedreht = await pdfSeitenRotieren(quelle, 90, "alle");
    const nochmal = await pdfSeitenRotieren(gedreht, 270, "1");
    expect((await pdfInfo(nochmal)).seiten).toBe(3);
    const doc = await PDFDocument.load(nochmal);
    expect(doc.getPage(0).getRotation().angle).toBe(0); // 90 + 270 = 360 → 0
    expect(doc.getPage(1).getRotation().angle).toBe(90);

    const wenigerSeiten = await pdfSeitenLoeschen(quelle, "2");
    expect((await pdfInfo(wenigerSeiten)).seiten).toBe(2);
    await expect(pdfSeitenLoeschen(quelle, "1-3")).rejects.toThrow(/übrig bleiben/);
  });

  it("parst Wasserzeichen-Farben tolerant mit Rot als Rückfall", () => {
    expect(farbeParsen("#00515A").b).toBeCloseTo(0x5a / 255, 5);
    expect(farbeParsen("00515A").g).toBeCloseTo(0x51 / 255, 5);
    expect(farbeParsen("kaputt")).toEqual(farbeParsen(undefined));
    expect(farbeParsen()).toEqual({ r: 192 / 255, g: 57 / 255, b: 43 / 255 });
  });

  it("weist Nicht-PDFs mit verständlicher Meldung ab", async () => {
    await expect(pdfInfo(new Uint8Array([1, 2, 3]))).rejects.toThrow(/kein lesbares PDF/);
  });
});
