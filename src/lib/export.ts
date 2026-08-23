// Export-Brücke (1.10): Speichern-Dialog + Datei schreiben.
import { invoke, isTauri } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import { sessionsRepository } from "@/app/verlaeufe";
import { exportDateiname, exportiereCsv, exportiereJson } from "@/core/export/session-export";

/** Exportiert eine Session als JSON oder CSV; false = Nutzer hat den Dialog abgebrochen. */
export async function sessionExportieren(
  sessionId: number,
  format: "json" | "csv",
): Promise<boolean> {
  if (!isTauri()) throw new Error("Der Export ist nur in der App verfügbar.");
  const repo = sessionsRepository();
  const session = await repo.nachId(sessionId);
  if (!session) throw new Error("Verlauf nicht gefunden.");
  const nachrichten = await repo.nachrichten(sessionId);
  const inhalt =
    format === "json"
      ? exportiereJson({ session, nachrichten })
      : exportiereCsv({ session, nachrichten });
  const pfad = await save({
    defaultPath: exportDateiname(sessionId, format, new Date()),
    filters: [
      format === "json"
        ? { name: "JSON", extensions: ["json"] }
        : { name: "CSV", extensions: ["csv"] },
    ],
  });
  if (!pfad) return false;
  await invoke("export_schreiben", { pfad, inhalt });
  return true;
}
