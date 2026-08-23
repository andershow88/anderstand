// Session-Export (1.10) nach dem Merkuly-Spike (docs/session-export-design.md):
// JSON mit stabilem Feldsatz; CSV deutsch (Semikolon, UTF-8 mit BOM, dd.MM.yyyy HH:mm:ss),
// RFC-4180-Quoting und Formel-Injection-Schutz. Nur Klartext-Inhalte, keine internen Blobs.
import type { MessageRow, SessionRow } from "@/db/schema";

export interface ExportDaten {
  session: SessionRow;
  nachrichten: MessageRow[];
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** dd.MM.yyyy HH:mm:ss (lokale Zeit, deutsches Excel). */
export function formatiereZeit(d: Date): string {
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Dateiname `Anderstand_Session_{id}_{yyyyMMdd_HHmm}.{endung}`. */
export function exportDateiname(sessionId: number, endung: "json" | "csv", jetzt: Date): string {
  const stempel = `${jetzt.getFullYear()}${pad(jetzt.getMonth() + 1)}${pad(jetzt.getDate())}_${pad(jetzt.getHours())}${pad(jetzt.getMinutes())}`;
  return `Anderstand_Session_${sessionId}_${stempel}.${endung}`;
}

export function exportiereJson(daten: ExportDaten): string {
  const { session, nachrichten } = daten;
  return JSON.stringify(
    {
      id: session.id,
      titel: session.titel,
      kanal: session.kanal,
      erstelltAm: session.erstelltAm.toISOString(),
      geaendertAm: session.aktualisiertAm.toISOString(),
      messages: nachrichten.map((n) => ({
        rolle: n.rolle,
        text: n.inhalt,
        zeitpunkt: n.erstelltAm.toISOString(),
        modell: n.modell ?? null,
      })),
    },
    null,
    2,
  );
}

/** RFC-4180-Feld mit "-Verdopplung; Formel-Injection-Schutz per führendem Apostroph
 *  bei =, @, Tab und CR (bewusst NICHT bei - und +, siehe Spike D3). */
export function csvFeld(wert: string): string {
  let s = wert;
  if (/^[=@\t\r]/.test(s)) s = `'${s}`;
  if (/[";\n\r]/.test(s)) s = `"${s.replaceAll('"', '""')}"`;
  return s;
}

const BOM = "﻿";

export function exportiereCsv(daten: ExportDaten): string {
  const zeilen = [
    "Zeitpunkt;Rolle;Modell;Text",
    ...daten.nachrichten.map((n) =>
      [formatiereZeit(n.erstelltAm), n.rolle, n.modell ?? "", n.inhalt].map(csvFeld).join(";"),
    ),
  ];
  return BOM + zeilen.join("\r\n") + "\r\n";
}
