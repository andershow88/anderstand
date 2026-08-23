// Vorschlags-Chips der Start-Eingabekarte je Ziel. Übergangslösung: feste Liste,
// übernommen aus Merkulys AdminParameter (Bereich „Startseite/…"); ab Aufgabe 1.7
// kommen sie aus der `suggestions`-Tabelle und sind in den Einstellungen pflegbar.
import type { ZielId } from "./module";

export const VORSCHLAEGE: Readonly<Partial<Record<ZielId, readonly string[]>>> = {
  chat: [
    "Formuliere diese E-Mail freundlicher",
    "Fasse diesen Text zusammen",
    "Erkläre mir einen Begriff",
    "Übersetze ins Englische",
  ],
  url: [
    "Analysiere diese Webseite",
    "Fasse den Inhalt einer URL zusammen",
    "Prüfe die Seite auf Risiken",
    "Extrahiere die wichtigsten Fakten",
  ],
  bild: [
    "Erzeuge ein modernes Dashboard-Mockup",
    "Erstelle ein Icon im Anderstand-Stil",
    "Visualisiere eine Prozessgrafik",
    "Erzeuge ein realistisches Produktbild",
  ],
};

export function vorschlaegeFuer(ziel: ZielId): readonly string[] {
  return VORSCHLAEGE[ziel] ?? [];
}
