// Datenschutz-Prüfer (1.9): deterministische Erkennung sensibler Angaben VOR dem Senden.
// Regeln wortgetreu aus Merkulys SensibleDatenPruefer portiert (ohne den bankspezifischen
// Host-Regex); anders als Merkuly nicht blockierend, sondern als abschaltbarer Hinweis (docs/04).

export interface Befund {
  kategorie: string;
  /** Gekürzte Fundstelle – nur für die lokale Anzeige, wird nie geloggt oder gespeichert. */
  fundstelle: string;
}

const IBAN_RE = /\b[A-Za-z]{2}\d{2}[A-Za-z0-9]{11,30}\b/;
const IBAN_KOMPAKT_RE = /[A-Za-z]{2}\d{2}[A-Za-z0-9]{15,30}/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const TELEFON_PLUS_RE = /\+49[\d\s\-/]{6,}/;
const TELEFON_KW_RE = /\b(Tel|Telefon|Handy|Mobil)\b[.:\s]*[\d\s\-/()]{6,}/i;
const BIC_RE = /\b(BIC|SWIFT)\b[:\s]*[A-Za-z0-9]{8,11}\b/i;
const NUMMER_RE = /\b(Konto|Kunden|Personal|Depot|Vertrags)[-\s]?(nummer|nr)\b[.:\s]*\S+/i;
const GEBURT_RE = /\bgeb(oren|\.)?(\s?am)?\b[:\s]*\d{1,2}\.\d{1,2}\.\d{2,4}/i;
const VERTRAULICH_RE =
  /\b(streng\s+)?vertraulich\b|\bnur\s+f(ü|ue)r\s+den\s+internen\s+gebrauch\b/i;

function kurz(s: string): string {
  return s.length <= 40 ? s : `${s.slice(0, 40)}…`;
}

/** Prüft den Text (plus eine leerzeichenbereinigte Kopie für getrennt geschriebene
 *  IBANs/Telefonnummern). Liefert je Kategorie höchstens einen Fund. */
// Ersatz für Merkulys 1-s-Regex-Timeout: sehr große Pastes nur am Anfang prüfen,
// damit backtrackende Muster (z. B. EMAIL_RE) die UI nicht einfrieren.
const MAX_PRUEFLAENGE = 20_000;

export function pruefeSensibleDaten(eingabe: string): Befund[] {
  const befunde: Befund[] = [];
  if (!eingabe.trim()) return befunde;
  const text = eingabe.length > MAX_PRUEFLAENGE ? eingabe.slice(0, MAX_PRUEFLAENGE) : eingabe;
  const kompakt = text.replace(/\s+/g, "");

  const nimm = (kategorie: string, treffer: RegExpMatchArray | null) => {
    if (treffer) befunde.push({ kategorie, fundstelle: kurz(treffer[0]) });
  };

  nimm("IBAN", text.match(IBAN_RE) ?? kompakt.match(IBAN_KOMPAKT_RE));
  nimm("E-Mail", text.match(EMAIL_RE));
  nimm(
    "Telefon",
    text.match(TELEFON_PLUS_RE) ?? kompakt.match(TELEFON_PLUS_RE) ?? text.match(TELEFON_KW_RE),
  );
  nimm("BIC/SWIFT", text.match(BIC_RE));
  nimm("Nummer", text.match(NUMMER_RE));
  nimm("Geburtsdatum", text.match(GEBURT_RE));
  nimm("Vertraulich-Marker", text.match(VERTRAULICH_RE));
  return befunde;
}

export const DATENSCHUTZ_KEY = "datenschutz.pruefer";

/** Einstellungen-Wert (an/aus); leer/unbekannt = an (fail-safe). */
export function prueferAktiv(wert: string | null): boolean {
  return wert !== "aus";
}
