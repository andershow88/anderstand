// Text + KI-Stichpunkte (5.5) nach Merkulys PdfKiService: Prompt-Aufbau und Grenzen.

export const STICHPUNKTE_MAX_ZEICHEN = 18_000;
export const STICHPUNKTE_MIN_ZEICHEN = 50;

/** Default-Anweisung wortgetreu aus der Referenz. */
export const STICHPUNKTE_STANDARD_ANWEISUNG =
  "Fasse den folgenden Dokumentinhalt in 5 prägnanten Bullet-Points zusammen. Nutze Markdown.";

/** Baut den Prompt: eigene Anweisung oder Standard, dann der (gedeckelte) Dokumenttext. */
export function stichpunkteAnfrage(text: string, anweisung?: string): string {
  const inhalt = text.trim();
  if (inhalt.length < STICHPUNKTE_MIN_ZEICHEN) {
    throw new Error(
      "Das Dokument enthält kaum Text – vermutlich ein Scan. Lass es zuerst durch die OCR laufen.",
    );
  }
  const gedeckelt =
    inhalt.length > STICHPUNKTE_MAX_ZEICHEN
      ? `${inhalt.slice(0, STICHPUNKTE_MAX_ZEICHEN)}\n... (gekürzt)`
      : inhalt;
  const kopf = anweisung?.trim() || STICHPUNKTE_STANDARD_ANWEISUNG;
  return `${kopf}\n\n--- Dokument-Inhalt ---\n${gedeckelt}`;
}
