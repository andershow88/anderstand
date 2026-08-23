// Passwort-Generator (5.5) nach Merkulys PdfSicherheitService: verwechslungsarme
// Zeichensätze (ohne l/o, I/O, 0/1), CSPRNG ohne Modulo-Bias, Fisher-Yates-Shuffle.

export interface PasswortOptionen {
  /** 8–64, Standard 16. */
  laenge: number;
  sonderzeichen: boolean;
}

export const PASSWORT_STANDARD: PasswortOptionen = { laenge: 16, sonderzeichen: true };

// Merkuly-Sets: bewusst ohne leicht verwechselbare Zeichen
const KLEIN = "abcdefghijkmnpqrstuvwxyz";
const GROSS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const ZIFFERN = "23456789";
const SONDER = "-_!$%&*+?";

/** Gleichverteilte Zufallszahl < max ohne Modulo-Bias (Rejection Sampling). */
function zufallUnter(max: number, zufall: (bytes: Uint32Array) => void): number {
  const grenze = Math.floor(0x100000000 / max) * max;
  const puffer = new Uint32Array(1);
  for (;;) {
    zufall(puffer);
    if (puffer[0] < grenze) return puffer[0] % max;
  }
}

export function passwortErzeugen(
  optionen: PasswortOptionen = PASSWORT_STANDARD,
  zufall: (bytes: Uint32Array) => void = (b) => crypto.getRandomValues(b),
): string {
  const laenge = Math.max(8, Math.min(64, Math.floor(optionen.laenge)));
  const vorrat = KLEIN + GROSS + ZIFFERN + (optionen.sonderzeichen ? SONDER : "");

  // Garantie wie die Referenz: je ein Zeichen aus jeder aktiven Klasse
  const klassen = [KLEIN, GROSS, ZIFFERN, ...(optionen.sonderzeichen ? [SONDER] : [])];
  const zeichen: string[] = klassen.map((k) => k[zufallUnter(k.length, zufall)]);
  while (zeichen.length < laenge) {
    zeichen.push(vorrat[zufallUnter(vorrat.length, zufall)]);
  }
  for (let i = zeichen.length - 1; i > 0; i--) {
    const j = zufallUnter(i + 1, zufall);
    [zeichen[i], zeichen[j]] = [zeichen[j], zeichen[i]];
  }
  return zeichen.slice(0, laenge).join("");
}

/** Mehrere Passwörter auf einmal (Merkuly: 1–10, UI-Standard 5). */
export function passwoerterErzeugen(
  anzahl: number,
  optionen: PasswortOptionen = PASSWORT_STANDARD,
  zufall?: (bytes: Uint32Array) => void,
): string[] {
  const n = Math.max(1, Math.min(10, Math.floor(anzahl)));
  return Array.from({ length: n }, () =>
    zufall ? passwortErzeugen(optionen, zufall) : passwortErzeugen(optionen),
  );
}
