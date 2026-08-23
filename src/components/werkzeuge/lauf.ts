// Nicht-Komponenten-Helfer der Werkzeuge (getrennt von rahmen.tsx wegen Fast Refresh).
import { useState } from "react";
import { werkzeugErgebnisSpeichern } from "@/lib/werkzeug-export";

export interface GewaehlteDatei {
  name: string;
  bytes: Uint8Array;
}

/** Lauf-Zustand eines Werkzeugs: busy-Flag + deutsche Fehlermeldung. */
export function useLauf() {
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  async function ausfuehren(arbeit: () => Promise<void>) {
    setBeschaeftigt(true);
    setFehler(null);
    try {
      await arbeit();
    } catch (f) {
      // Tauri-Commands lehnen mit dem rohen String ab – das ist bereits die deutsche Meldung
      setFehler(f instanceof Error ? f.message : typeof f === "string" ? f : "Unbekannter Fehler.");
    } finally {
      setBeschaeftigt(false);
    }
  }
  return { beschaeftigt, fehler, setFehler, ausfuehren };
}

/** Ergebnis-Bytes über den Speichern-Dialog sichern. */
export async function ergebnisSpeichern(
  vorschlag: string,
  filterName: string,
  endungen: string[],
  bytes: Uint8Array,
): Promise<void> {
  await werkzeugErgebnisSpeichern(vorschlag, filterName, endungen, bytes);
}

/** Basisname ohne Endung, für Ergebnis-Dateinamen wie „bericht_clean.pdf". */
export function basisname(dateiname: string): string {
  return dateiname.replace(/\.[^.]+$/, "");
}
