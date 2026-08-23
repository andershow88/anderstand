// Vorlagen-Logik (1.8): {Platzhalter} erkennen und den /-Schnellzugriff filtern.

/** Findet alle {Platzhalter} einer Vorlage (eindeutig, in Reihenfolge). */
export function platzhalterIn(text: string): string[] {
  const treffer = text.match(/\{[^{}\n]{1,40}\}/g) ?? [];
  return [...new Set(treffer)];
}

/** Filter für den /-Schnellzugriff: „/befehl" matcht Name (Wortanfänge, ohne Groß/Klein). */
export function passtZurEingabe(name: string, eingabe: string): boolean {
  const suchwort = eingabe.replace(/^\//, "").trim().toLowerCase();
  if (!suchwort) return true;
  return name.toLowerCase().includes(suchwort);
}
