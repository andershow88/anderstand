// Markdown → vorlesbarer Klartext (6.1): entfernt Formatierung, ersetzt Codeblöcke
// durch einen Hinweis und behält nur den Sprechtext.

export function markdownZuKlartext(markdown: string): string {
  let text = markdown;
  // Codeblöcke komplett ersetzen – Quelltext vorzulesen ist sinnlos
  text = text.replace(/```[\s\S]*?```/g, " Codebeispiel ausgelassen. ");
  text = text.replace(/`([^`\n]+)`/g, "$1");
  // Bilder raus, Links auf den Linktext reduzieren
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  // Überschriften, Hervorhebungen, Zitate, Trennlinien
  text = text.replace(/^#{1,6}\s+/gm, "");
  text = text.replace(/(\*\*|__)(.*?)\1/g, "$2");
  text = text.replace(/(\*|_)(?=\S)(.*?)(?<=\S)\1/g, "$2");
  text = text.replace(/~~(.*?)~~/g, "$1");
  text = text.replace(/^>\s?/gm, "");
  text = text.replace(/^[ \t]*([-*_])\s*\1\s*\1[-*_\s]*$/gm, "");
  // Listenzeichen und Tabellenränder glätten
  text = text.replace(/^[ \t]*[-*+]\s+/gm, "");
  text = text.replace(/^[ \t]*\d+\.\s+/gm, "");
  text = text.replace(/^\|.*\|$/gm, (zeile) =>
    zeile
      .split("|")
      .map((z) => z.trim())
      .filter(Boolean)
      .join(", "),
  );
  text = text.replace(/^[ \t]*[:\-| ]+[ \t]*$/gm, "");
  // Rohe URLs auf den Hostnamen reduzieren – niemand will Query-Strings hören
  text = text.replace(/https?:\/\/\S+/g, (roh) => {
    try {
      return new URL(roh).host;
    } catch {
      return "(Link)";
    }
  });
  // Whitespace zusammenfassen
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const VORLESE_MAX_ZEICHEN = 6000;

/** Kürzt am letzten Satzende vor dem Limit (Merkuly-Muster) – abgehackte Sätze klingen kaputt. */
export function kuerzeAmSatzende(text: string, maxZeichen = VORLESE_MAX_ZEICHEN): string {
  if (text.length <= maxZeichen) return text;
  const ausschnitt = text.slice(0, maxZeichen);
  const letzterPunkt = Math.max(
    ausschnitt.lastIndexOf(". "),
    ausschnitt.lastIndexOf("! "),
    ausschnitt.lastIndexOf("? "),
    ausschnitt.lastIndexOf(".\n"),
  );
  return letzterPunkt > maxZeichen / 2 ? ausschnitt.slice(0, letzterPunkt + 1) : ausschnitt;
}
