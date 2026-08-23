import { describe, expect, it } from "vitest";
import { crc32, zipErstellen } from "./zip";

describe("zipErstellen", () => {
  it("berechnet CRC32 nach bekannten Vektoren", () => {
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926");
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it("erzeugt ein strukturell gültiges STORE-Archiv", () => {
    const inhalt = new TextEncoder().encode("Hallo Anderstand");
    const archiv = zipErstellen([
      { name: "seite_001.png", bytes: inhalt },
      { name: "ordner/seite_002.png", bytes: new Uint8Array([1, 2, 3]) },
    ]);
    const sicht = new DataView(archiv.buffer);
    // Local Header am Anfang, EOCD am Ende
    expect(sicht.getUint32(0, true)).toBe(0x04034b50);
    expect(sicht.getUint32(archiv.length - 22, true)).toBe(0x06054b50);
    // EOCD: 2 Einträge
    expect(sicht.getUint16(archiv.length - 22 + 10, true)).toBe(2);
    // Central Directory beginnt am notierten Versatz
    const zentralVersatz = sicht.getUint32(archiv.length - 22 + 16, true);
    expect(sicht.getUint32(zentralVersatz, true)).toBe(0x02014b50);
    // Inhalt liegt unkomprimiert im Archiv
    expect(
      new TextDecoder().decode(
        archiv.slice(30 + "seite_001.png".length, 30 + "seite_001.png".length + inhalt.length),
      ),
    ).toBe("Hallo Anderstand");
    expect(() => zipErstellen([])).toThrow(/Keine Dateien/);
  });
});
