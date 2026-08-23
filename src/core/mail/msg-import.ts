// .msg-Import (6.5) über @kenjiuno/msgreader: normalisiert die MAPI-Felder auf unser
// Mail-Modell; Anhänge nur als Metadaten, HTML-Body fällt auf Text zurück.
import MsgReader from "@kenjiuno/msgreader";
import { htmlZuText } from "../url/html-text";

export const MSG_MAX_BYTES = 25 * 1024 * 1024;
export const MSG_MAX_INHALT_ZEICHEN = 256_000;

export interface ImportierteMail {
  betreff: string;
  absenderName: string;
  absenderAdresse: string;
  an: string;
  cc: string;
  empfangenAm: Date | null;
  prioritaet: "hoch" | "normal" | "niedrig";
  inhalt: string;
  anhaenge: { name: string; groesseBytes: number }[];
}

interface MsgFeld {
  dataType?: string;
  name?: string;
  email?: string;
  smtpAddress?: string;
  recipType?: "to" | "cc" | "bcc";
  fileName?: string;
  contentLength?: number;
}

function empfaengerZeile(felder: MsgFeld[] | undefined, typ: "to" | "cc"): string {
  return (felder ?? [])
    .filter((f) => (f.recipType ?? "to") === typ)
    .map((f) => {
      const name = f.name?.trim() ?? "";
      const adresse = (f.smtpAddress ?? f.email ?? "").trim();
      if (name && adresse && name !== adresse) return `${name} <${adresse}>`;
      return adresse || name;
    })
    .filter(Boolean)
    .join(", ");
}

function datumAus(wert: string | undefined): Date | null {
  if (!wert) return null;
  const datum = new Date(wert);
  return Number.isNaN(datum.getTime()) ? null : datum;
}

/** Parst eine .msg-Datei; wirft mit deutscher Meldung, wenn sie unlesbar ist. */
export function msgParsen(dateiname: string, bytes: Uint8Array): ImportierteMail {
  if (bytes.byteLength === 0) throw new Error(`„${dateiname}" ist leer.`);
  if (bytes.byteLength > MSG_MAX_BYTES) {
    throw new Error(`„${dateiname}" ist zu groß (maximal 25 MB).`);
  }
  let daten: ReturnType<MsgReader["getFileData"]>;
  try {
    daten = new MsgReader(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    ).getFileData();
  } catch {
    throw new Error(`„${dateiname}" ist keine lesbare Outlook-Nachricht (.msg).`);
  }
  // msgreader wirft bei Fremddaten nicht, sondern liefert error / dataType null
  const roh = daten as { error?: string; dataType?: string | null };
  if (roh.error || roh.dataType === null || roh.dataType === undefined) {
    throw new Error(`„${dateiname}" ist keine lesbare Outlook-Nachricht (.msg).`);
  }

  let inhalt = daten.body?.trim() ?? "";
  if (!inhalt && daten.bodyHtml) inhalt = htmlZuText(daten.bodyHtml).text;
  if (inhalt.length > MSG_MAX_INHALT_ZEICHEN) {
    inhalt = `${inhalt.slice(0, MSG_MAX_INHALT_ZEICHEN)}\n... (gekürzt)`;
  }

  const wichtigkeit = (daten as { importance?: number }).importance;
  const anhaenge = (daten.attachments ?? [])
    .map((a) => ({
      name: (a as MsgFeld).fileName?.trim() ?? "anhang",
      groesseBytes: (a as MsgFeld).contentLength ?? 0,
    }))
    // Eingebettete Inline-Bilder ohne echten Namen interessieren nicht
    .filter((a) => a.name !== "anhang" || a.groesseBytes > 0);

  return {
    betreff: daten.subject?.trim() || dateiname.replace(/\.msg$/i, ""),
    absenderName: daten.senderName?.trim() ?? "",
    absenderAdresse: (daten.senderSmtpAddress ?? daten.senderEmail ?? "").trim(),
    an: empfaengerZeile(daten.recipients as MsgFeld[], "to"),
    cc: empfaengerZeile(daten.recipients as MsgFeld[], "cc"),
    empfangenAm: datumAus(daten.messageDeliveryTime ?? daten.clientSubmitTime),
    prioritaet: wichtigkeit === 2 ? "hoch" : wichtigkeit === 0 ? "niedrig" : "normal",
    inhalt,
    anhaenge,
  };
}
