import { describe, expect, it } from "vitest";
import {
  MAX_BILDER,
  base64ZuBytes,
  bytesZuBase64,
  erkenneBildTyp,
  jpegName,
  pruefeAnzahl,
  pruefeBild,
} from "./bilder";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);

describe("Bild-Anhänge", () => {
  it("erkennt PNG/JPEG/WEBP an Magic Bytes und lehnt anderes ab", () => {
    expect(erkenneBildTyp(PNG)).toBe("image/png");
    expect(erkenneBildTyp(JPEG)).toBe("image/jpeg");
    expect(erkenneBildTyp(WEBP)).toBe("image/webp");
    expect(erkenneBildTyp(new TextEncoder().encode("<svg xmlns='…'/>"))).toBeNull();
    expect(pruefeBild(new TextEncoder().encode("GIF89a")).fehler).toMatch(/PNG/);
  });

  it("begrenzt Größe und Anzahl wie Merkuly", () => {
    const zuGross = new Uint8Array(10 * 1024 * 1024 + 1);
    expect(pruefeBild(zuGross).fehler).toMatch(/10 MB/);
    expect(pruefeAnzahl(3, 1)).toBeNull();
    expect(pruefeAnzahl(3, 2)).toMatch(new RegExp(String(MAX_BILDER)));
  });

  it("mappt Dateinamen auf .jpg und wandelt Base64 verlustfrei", () => {
    expect(jpegName("shot.png")).toBe("shot.jpg");
    expect(jpegName("Foto.JPEG")).toBe("Foto.jpg");
    const rund = bytesZuBase64(PNG);
    expect(base64ZuBytes(rund)).toEqual(PNG);
  });
});
