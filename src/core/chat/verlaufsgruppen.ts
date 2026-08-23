// Gruppierung der Verläufe für die Sidebar (docs/03 §2: Heute/Gestern/7 Tage).

export type VerlaufsGruppe = "Heute" | "Gestern" | "Letzte 7 Tage" | "Älter";

export const GRUPPEN_REIHENFOLGE: readonly VerlaufsGruppe[] = [
  "Heute",
  "Gestern",
  "Letzte 7 Tage",
  "Älter",
];

/** Ordnet einen Zeitpunkt relativ zu „jetzt" einer Sidebar-Gruppe zu (lokale Kalendertage). */
export function verlaufsGruppe(zeitpunkt: Date, jetzt: Date): VerlaufsGruppe {
  const tagesanfang = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const heute = tagesanfang(jetzt);
  const tag = tagesanfang(zeitpunkt);
  const differenzTage = Math.round((heute - tag) / 86_400_000);
  if (differenzTage <= 0) return "Heute";
  if (differenzTage === 1) return "Gestern";
  if (differenzTage < 7) return "Letzte 7 Tage";
  return "Älter";
}

export function gruppiere<T>(
  eintraege: readonly T[],
  zeitpunktVon: (e: T) => Date,
  jetzt: Date,
): { gruppe: VerlaufsGruppe; eintraege: T[] }[] {
  const karte = new Map<VerlaufsGruppe, T[]>();
  for (const eintrag of eintraege) {
    const gruppe = verlaufsGruppe(zeitpunktVon(eintrag), jetzt);
    karte.set(gruppe, [...(karte.get(gruppe) ?? []), eintrag]);
  }
  return GRUPPEN_REIHENFOLGE.filter((g) => karte.has(g)).map((gruppe) => ({
    gruppe,
    eintraege: karte.get(gruppe)!,
  }));
}
