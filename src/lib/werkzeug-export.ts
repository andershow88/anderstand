// Speichern-Dialog + Schreiben für Werkzeug-Ergebnisse (PDF, Bilder, Text).
import { invoke, isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { bytesZuBase64 } from "@/core/anhaenge/bilder";

/** Öffnet den Speichern-Dialog und schreibt die Bytes; false = abgebrochen. */
export async function werkzeugErgebnisSpeichern(
  vorschlag: string,
  filterName: string,
  endungen: string[],
  bytes: Uint8Array,
): Promise<boolean> {
  if (!isTauri()) throw new Error("Das Speichern ist nur in der App verfügbar.");
  const pfad = await save({
    defaultPath: vorschlag,
    filters: [{ name: filterName, extensions: endungen }],
  });
  if (!pfad) return false;
  await invoke("werkzeug_exportieren", { pfad, datenBase64: bytesZuBase64(bytes) }).catch(
    (f: unknown) => {
      throw f instanceof Error ? f : new Error(String(f));
    },
  );
  return true;
}
