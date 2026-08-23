// Brücke zu den Datei-Commands (1.5) + Verkleinerung im Webview (Canvas).
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  MAX_KANTE_PX,
  base64ZuBytes,
  bytesZuBase64,
  jpegName,
  pruefeBild,
} from "@/core/anhaenge/bilder";

export interface NeuerBildAnhang {
  dateiname: string;
  mime: string;
  base64: string;
  groesseBytes: number;
}

/** Prüft (Magic Bytes, Größe) und verkleinert auf max. 1568 px (JPEG 0.85, Merkuly-Werte). */
export async function bildVorbereiten(
  dateiname: string,
  bytes: Uint8Array,
): Promise<NeuerBildAnhang> {
  const pruefung = pruefeBild(bytes);
  if (!pruefung.ok || !pruefung.mime) throw new Error(pruefung.fehler);
  const blob = new Blob([bytes.slice().buffer], { type: pruefung.mime });
  const bitmap = await createImageBitmap(blob);
  try {
    const laengste = Math.max(bitmap.width, bitmap.height);
    if (laengste <= MAX_KANTE_PX) {
      return {
        dateiname,
        mime: pruefung.mime,
        base64: bytesZuBase64(bytes),
        groesseBytes: bytes.byteLength,
      };
    }
    const faktor = MAX_KANTE_PX / laengste;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * faktor);
    canvas.height = Math.round(bitmap.height * faktor);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const klein: Blob = await new Promise((aufloesen, ablehnen) =>
      canvas.toBlob(
        (b) => (b ? aufloesen(b) : ablehnen(new Error("Bild konnte nicht verkleinert werden."))),
        "image/jpeg",
        0.85,
      ),
    );
    const kleineBytes = new Uint8Array(await klein.arrayBuffer());
    return {
      dateiname: jpegName(dateiname),
      mime: "image/jpeg",
      base64: bytesZuBase64(kleineBytes),
      groesseBytes: kleineBytes.byteLength,
    };
  } finally {
    bitmap.close();
  }
}

export async function anhangSpeichern(anhang: NeuerBildAnhang): Promise<string> {
  if (!isTauri()) throw new Error("Anhänge sind nur in der App verfügbar.");
  return invoke<string>("anhang_speichern", {
    dateiname: anhang.dateiname,
    datenBase64: anhang.base64,
  });
}

/** Speichert beliebige Datei-Bytes unter files/ und liefert den Relativpfad (z. B. Wissensbasis). */
export async function dateiSpeichern(dateiname: string, bytes: Uint8Array): Promise<string> {
  if (!isTauri()) throw new Error("Dateien sind nur in der App verfügbar.");
  return invoke<string>("anhang_speichern", { dateiname, datenBase64: bytesZuBase64(bytes) });
}

/** Löscht eine Anhangsdatei unter files/ (Aufräumen beim Verlauf-Löschen). */
export async function anhangLoeschen(pfad: string): Promise<void> {
  if (!isTauri()) return;
  await invoke("anhang_loeschen", { pfad });
}

export async function anhangLesen(pfad: string): Promise<Uint8Array> {
  if (!isTauri()) throw new Error("Anhänge sind nur in der App verfügbar.");
  return base64ZuBytes(await invoke<string>("anhang_lesen", { pfad }));
}

/** Interaktiver Bildschirmausschnitt; null = Nutzer hat abgebrochen. */
export async function screenshotAufnehmen(): Promise<Uint8Array | null> {
  if (!isTauri()) throw new Error("Bildschirmaufnahme ist nur in der App verfügbar.");
  const base64 = await invoke<string | null>("bildschirmfoto_aufnehmen");
  return base64 ? base64ZuBytes(base64) : null;
}
