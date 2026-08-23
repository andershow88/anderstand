// Chunking für die Wissensbasis (4.2) – Parameter und Logik wortgetreu nach Merkulys
// WissensbasisService: zeichenbasiert (≈ 800 Tokens × 4), Schnitt an der letzten Wortgrenze.

export const CHUNK_GROESSE_ZEICHEN = 3200;
export const CHUNK_OVERLAP_ZEICHEN = 600;
/** Rückschau-Fenster für die Wortgrenzen-Suche am Chunk-Ende. */
const WORTGRENZE_RUECKSCHAU = 200;

export interface TextChunk {
  text: string;
  /** Startposition im Gesamttext – Grundlage der Seitenschätzung. */
  startIndex: number;
}

/** Zerlegt Text in überlappende Chunks; schneidet bevorzugt an Wortgrenzen. */
export function chunken(
  text: string,
  groesse = CHUNK_GROESSE_ZEICHEN,
  overlap = CHUNK_OVERLAP_ZEICHEN,
): TextChunk[] {
  if (groesse <= 0) groesse = CHUNK_GROESSE_ZEICHEN;
  if (overlap < 0 || overlap >= groesse) overlap = 0;
  const chunks: TextChunk[] = [];
  let pos = 0;
  while (pos < text.length) {
    let ende = Math.min(pos + groesse, text.length);
    if (ende < text.length) {
      // Letzte Wortgrenze in den letzten max. 200 Zeichen – aber nur, wenn der Chunk
      // dadurch nicht kleiner als die halbe Chunkgröße wird (Merkuly-Regel).
      const fenster = Math.min(ende - pos, WORTGRENZE_RUECKSCHAU);
      const ausschnitt = text.slice(ende - fenster, ende);
      const relativ = Math.max(
        ausschnitt.lastIndexOf(" "),
        ausschnitt.lastIndexOf("\n"),
        ausschnitt.lastIndexOf("\t"),
      );
      if (relativ >= 0) {
        const nahLetzte = ende - fenster + relativ;
        if (nahLetzte > pos + groesse / 2) ende = nahLetzte;
      }
    }
    const stueck = text.slice(pos, ende).trim();
    if (stueck.length > 0) chunks.push({ text: stueck, startIndex: pos });
    if (ende >= text.length) break; // letzter Chunk erreicht das Textende
    pos = Math.max(ende - overlap, pos + 1);
  }
  return chunks;
}

/** Geschätzte PDF-Startseite eines Chunks: linear über die Textposition (Merkuly-Muster). */
export function schaetzeSeite(
  startIndex: number,
  textLaenge: number,
  pdfSeiten: number | null,
): number | null {
  if (pdfSeiten === null || pdfSeiten <= 0 || textLaenge <= 0) return null;
  const seite = 1 + Math.floor((startIndex / textLaenge) * pdfSeiten);
  return Math.min(seite, pdfSeiten);
}
