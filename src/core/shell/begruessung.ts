// Tageszeit-Begrüßung wie in Merkulys Startbildschirm (vor 11 Uhr Morgen, vor 18 Uhr Tag, sonst Abend).
export type Begruessung = "Guten Morgen" | "Guten Tag" | "Guten Abend";

export function begruessung(stunde: number): Begruessung {
  if (stunde < 11) return "Guten Morgen";
  if (stunde < 18) return "Guten Tag";
  return "Guten Abend";
}
