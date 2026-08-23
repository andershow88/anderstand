// Aktionen der URL-Analyse (2.3), Anweisungen wörtlich aus Merkuly (Merkuly → Bütti).

export type UrlAktion =
  "zusammenfassen" | "erklaeren" | "uebersetzen" | "frage" | "kernaussagen" | "tonality" | "fakten";

export const URL_AKTIONEN: readonly {
  id: UrlAktion;
  titel: string;
  brauchtExtra: "nein" | "sprache" | "frage";
}[] = [
  { id: "zusammenfassen", titel: "Zusammenfassen", brauchtExtra: "nein" },
  { id: "kernaussagen", titel: "Kernaussagen", brauchtExtra: "nein" },
  { id: "erklaeren", titel: "Erklären", brauchtExtra: "nein" },
  { id: "uebersetzen", titel: "Übersetzen", brauchtExtra: "sprache" },
  { id: "frage", titel: "Frage stellen", brauchtExtra: "frage" },
  { id: "tonality", titel: "Tonalität", brauchtExtra: "nein" },
  { id: "fakten", titel: "Fakten & Zahlen", brauchtExtra: "nein" },
];

export function urlAnweisung(aktion: UrlAktion, extra?: string): string {
  switch (aktion) {
    case "erklaeren":
      return "Erkläre den Inhalt dieser Webseite einfach und verständlich für jemand mit wenig Vorwissen. Strukturiere die Erklärung mit Markdown-Überschriften und Stichpunkten.";
    case "uebersetzen":
      return `Übersetze den Inhalt dieser Webseite. Zielsprache: ${extra?.trim() || "Englisch"}. Liefere ausschließlich die Übersetzung in der Zielsprache und erhalte die Struktur (Überschriften, Absätze, Listen).`;
    case "frage":
      return `Beantworte folgende Frage anhand des Webseiten-Inhalts. Wenn die Antwort nicht im Text steht, sage das ehrlich.\n\nFrage: ${extra ?? ""}`;
    case "kernaussagen":
      return "Liste die 5 wichtigsten Kernaussagen dieser Webseite als knappe Bullet-Points auf. Nenne pro Aussage eine kurze Begründung.";
    case "tonality":
      return "Analysiere den Tonfall, die Zielgruppe und die Intention dieser Webseite. Markdown mit Überschriften.";
    case "fakten":
      return "Extrahiere alle Zahlen, Daten und Fakten aus dieser Webseite als Markdown-Tabelle (Spalten: Kennzahl, Wert, Kontext). Wenn keine Zahlen vorkommen, sage das ehrlich.";
    default:
      return "Fasse den Inhalt dieser Webseite kompakt zusammen — Hauptaussagen, Kernargumente, ggf. Kennzahlen. Verwende Markdown mit Stichpunkten.";
  }
}

/** Nutzer-Nachricht für den Anbieter (Merkuly-Muster: Anweisung + Quelle + Text). */
export function urlAnfrageText(
  aktion: UrlAktion,
  extra: string | undefined,
  url: string,
  text: string,
): string {
  return `${urlAnweisung(aktion, extra)}\n\n--- Webseiten-Inhalt (Quelle: ${url}) ---\n${text}`;
}
