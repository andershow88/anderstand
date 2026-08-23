// Aktionen der Dokumentenanalyse (2.2, Titelsatz aus docs/03 §3 / Merkuly).

export type DokumentAktion =
  "zusammenfassen" | "kernaussagen" | "erklaeren" | "uebersetzen" | "vertragspruefung" | "frage";

export const DOKUMENT_AKTIONEN: readonly {
  id: DokumentAktion;
  titel: string;
  brauchtExtra: "nein" | "sprache" | "frage";
}[] = [
  { id: "zusammenfassen", titel: "Zusammenfassen", brauchtExtra: "nein" },
  { id: "kernaussagen", titel: "Kernaussagen", brauchtExtra: "nein" },
  { id: "erklaeren", titel: "Erklären", brauchtExtra: "nein" },
  { id: "uebersetzen", titel: "Übersetzen", brauchtExtra: "sprache" },
  { id: "vertragspruefung", titel: "Vertragsprüfung", brauchtExtra: "nein" },
  { id: "frage", titel: "Frage stellen", brauchtExtra: "frage" },
];

export function dokumentAnweisung(aktion: DokumentAktion, extra?: string): string {
  switch (aktion) {
    case "kernaussagen":
      return "Liste die wichtigsten Kernaussagen des Dokuments als knappe Bullet-Points auf. Nenne pro Aussage eine kurze Begründung.";
    case "erklaeren":
      return `Erkläre den Inhalt des Dokuments einfach und verständlich${extra?.trim() ? ` für folgende Zielgruppe: ${extra.trim()}` : ""}. Strukturiere mit Markdown-Überschriften und Stichpunkten.`;
    case "uebersetzen":
      return `Übersetze das Dokument. Zielsprache: ${extra?.trim() || "Englisch"}. Liefere ausschließlich die Übersetzung und erhalte die Struktur.`;
    case "vertragspruefung":
      return "Prüfe das Dokument wie einen Vertrag: Vertragsparteien, Laufzeit und Kündigung, Pflichten, Kosten, Haftung, ungewöhnliche oder riskante Klauseln. Strukturiere mit Markdown. Weise darauf hin, dass dies keine Rechtsberatung ersetzt.";
    case "frage":
      return `Beantworte folgende Frage anhand des Dokuments. Wenn die Antwort nicht im Text steht, sage das ehrlich.\n\nFrage: ${extra ?? ""}`;
    default:
      return "Fasse das Dokument kompakt zusammen — Hauptaussagen, Kernargumente, ggf. Kennzahlen. Verwende Markdown mit Stichpunkten.";
  }
}

/** Nutzer-Nachricht für den Anbieter (Dateiname als Quelle, wie Merkuly). */
export function dokumentAnfrageText(
  aktion: DokumentAktion,
  extra: string | undefined,
  dateiname: string,
  text: string,
): string {
  return `${dokumentAnweisung(aktion, extra)}\n\n--- Dokument („${dateiname}") ---\n${text}`;
}
