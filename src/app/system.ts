// System-Service (7.2): Backup/Restore, Aufräumen (Orphan-Sweep + Protokoll-Retention),
// Update-Prüfung. Sammelt alle referenzierten Datei-Pfade aus den Repositories.
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { sql } from "drizzle-orm";
import { appDatenbank } from "./datenbank";

export interface UpdateInfo {
  aktuelle_version: string;
  neueste_version: string | null;
  url: string | null;
}

/** Backup der Datenbank als .db-Datei (VACUUM INTO); false = Dialog abgebrochen. */
export async function backupErstellen(): Promise<boolean> {
  const datum = new Date().toISOString().slice(0, 10);
  const ziel = await save({
    defaultPath: `anderstand-backup-${datum}.db`,
    filters: [{ name: "SQLite-Datenbank", extensions: ["db"] }],
  });
  if (!ziel) return false;
  await invoke("backup_erstellen", { zielPfad: ziel });
  return true;
}

/** Restore aus einer Backup-Datei; startet die App neu. false = abgebrochen. */
export async function restoreEinspielen(): Promise<boolean> {
  const quelle = await open({
    multiple: false,
    filters: [{ name: "SQLite-Datenbank", extensions: ["db"] }],
  });
  if (!quelle) return false;
  await invoke("restore_einspielen", { quellPfad: quelle });
  return true;
}

/** Alle in der DB referenzierten files/-Pfade (Anhänge, Dokumente, Bilder, Voice). */
export async function referenziertePfade(): Promise<string[]> {
  const db = appDatenbank();
  const zeilen = await db.all<[string]>(sql`
    SELECT pfad FROM attachments
    UNION SELECT pfad FROM documents
    UNION SELECT pfad FROM bilder
    UNION SELECT sample_pfad FROM voices WHERE sample_pfad IS NOT NULL
    UNION SELECT pfad FROM soundtracks`);
  return zeilen.map(([pfad]) => pfad);
}

export interface SweepErgebnis {
  geloescht: number;
  behalten: number;
}

/** Orphan-Sweep (ADR 0008): verwaiste Dateien unter files/ entfernen. */
export async function verwaisteDateienLoeschen(): Promise<SweepErgebnis> {
  const pfade = await referenziertePfade();
  return invoke<SweepErgebnis>("verwaiste_dateien_loeschen", { referenziertePfade: pfade });
}

/** Protokoll-Retention: request_log-Einträge älter als `tage` löschen; liefert die Anzahl. */
export async function protokollAufraeumen(tage: number): Promise<number> {
  const db = appDatenbank();
  const grenze = Date.now() - Math.max(1, tage) * 24 * 60 * 60 * 1000;
  const vorher = await db.get<[number] | null>(
    sql`SELECT COUNT(*) FROM request_log WHERE zeitpunkt < ${grenze}`,
  );
  await db.run(sql`DELETE FROM request_log WHERE zeitpunkt < ${grenze}`);
  return vorher?.[0] ?? 0;
}

export function updatePruefen(): Promise<UpdateInfo> {
  return invoke<UpdateInfo>("update_pruefen");
}
