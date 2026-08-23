// Bild-Anhänge (1.5): Grenzen und Validierung nach Merkuly (max. 4 Bilder, 10 MB,
// PNG/JPEG/WEBP per Magic Bytes; SVG bewusst ausgeschlossen), Verkleinerung auf 1568 px.

export const MAX_BILDER = 4;
export const MAX_BILD_BYTES = 10 * 1024 * 1024;
export const MAX_KANTE_PX = 1568;

export type BildMime = "image/png" | "image/jpeg" | "image/webp";

/** Erkennt den Bildtyp an den Magic Bytes – dem Client-MIME wird nicht vertraut. */
export function erkenneBildTyp(bytes: Uint8Array): BildMime | null {
  if (bytes.length >= 8) {
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (png.every((b, i) => bytes[i] === b)) return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export interface BildPruefung {
  ok: boolean;
  mime?: BildMime;
  fehler?: string;
}

export function pruefeBild(bytes: Uint8Array): BildPruefung {
  if (bytes.byteLength > MAX_BILD_BYTES) {
    return { ok: false, fehler: "Das Bild ist größer als 10 MB." };
  }
  const mime = erkenneBildTyp(bytes);
  if (!mime) {
    return { ok: false, fehler: "Nur PNG-, JPEG- und WebP-Bilder werden unterstützt." };
  }
  return { ok: true, mime };
}

export function pruefeAnzahl(vorhanden: number, neu: number): string | null {
  return vorhanden + neu > MAX_BILDER ? `Höchstens ${MAX_BILDER} Bilder je Nachricht.` : null;
}

/** JPEG-Dateiname nach der Verkleinerung (Merkuly-Konvention). */
export function jpegName(name: string): string {
  return name.replace(/\.(png|webp|jpeg|jpg)$/i, "") + ".jpg";
}

export function base64ZuBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function bytesZuBase64(bytes: Uint8Array): string {
  let bin = "";
  const stueck = 0x8000;
  for (let i = 0; i < bytes.length; i += stueck) {
    bin += String.fromCharCode(...bytes.subarray(i, i + stueck));
  }
  return btoa(bin);
}
