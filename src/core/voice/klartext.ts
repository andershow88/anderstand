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
  // Whitespace zusammenfassen
  return text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
