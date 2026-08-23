// QR-Code (5.5) nach Merkulys QRCoder-Parametern: ECC-Level Q, Modulgröße 5–50 (Default 20),
// optionale Farbe #RRGGBB für dunkle Module. Encoding über uqr, PNG-Rendern im Webview.
import { encode } from "uqr";

export interface QrOptionen {
  /** Pixel je Modul, 5–50 (Referenz-Default 20). */
  modulGroesse?: number;
  /** Dunkle Module als #RRGGBB (Standard Schwarz). */
  farbe?: string;
}

export const QR_MAX_ZEICHEN = 2000;

export interface QrMatrix {
  /** true = dunkles Modul; enthält bereits die Ruhezone. */
  module: boolean[][];
  groesse: number;
  modulGroesse: number;
  farbe: string;
}

export function qrMatrix(text: string, optionen: QrOptionen = {}): QrMatrix {
  const inhalt = text.trim();
  if (!inhalt) throw new Error("Bitte einen Inhalt für den QR-Code angeben.");
  if (inhalt.length > QR_MAX_ZEICHEN) {
    throw new Error(`Der Inhalt ist zu lang (maximal ${QR_MAX_ZEICHEN} Zeichen).`);
  }
  const ergebnis = encode(inhalt, { ecc: "Q", border: 2 });
  const modulGroesse = Math.max(5, Math.min(50, Math.round(optionen.modulGroesse ?? 20)));
  const farbe = /^#[0-9a-f]{6}$/i.test(optionen.farbe?.trim() ?? "")
    ? optionen.farbe!.trim()
    : "#000000";
  return { module: ergebnis.data, groesse: ergebnis.size, modulGroesse, farbe };
}

/** QR-Vorlagen wie die Referenz (WLAN, vCard, Termin …). */
export const QR_VORLAGEN: { id: string; titel: string; inhalt: string }[] = [
  { id: "url", titel: "Link", inhalt: "https://example.org" },
  { id: "wifi", titel: "WLAN", inhalt: "WIFI:S:MeinWLAN;T:WPA;P:DeinPasswort;;" },
  { id: "tel", titel: "Telefon", inhalt: "tel:+49891234567" },
  { id: "mail", titel: "E-Mail", inhalt: "mailto:name@example.org?subject=Betreff&body=Hallo" },
  {
    id: "vcard",
    titel: "Kontakt",
    inhalt:
      "BEGIN:VCARD\nVERSION:3.0\nN:Nachname;Vorname\nORG:Firma\nTEL:+49891234567\nEMAIL:name@example.org\nEND:VCARD",
  },
  {
    id: "event",
    titel: "Termin",
    inhalt:
      "BEGIN:VEVENT\nSUMMARY:Besprechung\nDTSTART:20260901T100000\nDTEND:20260901T110000\nLOCATION:München\nEND:VEVENT",
  },
  { id: "geo", titel: "Ort", inhalt: "geo:48.1371,11.5754" },
  { id: "text", titel: "Freitext", inhalt: "" },
];
