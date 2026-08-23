// SemVer-Vergleich für die Update-Prüfung (7.2): „1.10.0“ ist neuer als „1.9.0“,
// Vorab-Versionen (1.0.0-beta) gelten als älter als das Release.

export interface Version {
  haupt: number;
  neben: number;
  patch: number;
  vorab: string | null;
}

export function versionParsen(roh: string): Version | null {
  const treffer = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    roh.trim(),
  );
  if (!treffer) return null;
  return {
    haupt: Number(treffer[1]),
    neben: Number(treffer[2]),
    patch: Number(treffer[3]),
    vorab: treffer[4] ?? null,
  };
}

/** <0: a älter, 0: gleich, >0: a neuer. */
export function versionVergleich(a: Version, b: Version): number {
  for (const feld of ["haupt", "neben", "patch"] as const) {
    if (a[feld] !== b[feld]) return a[feld] - b[feld];
  }
  if (a.vorab === b.vorab) return 0;
  if (a.vorab === null) return 1;
  if (b.vorab === null) return -1;
  return a.vorab.localeCompare(b.vorab);
}

/** true, wenn `neueste` eine echte neuere Version als `aktuelle` ist (nie ein Downgrade). */
export function istNeuereVersion(aktuelle: string, neueste: string): boolean {
  const a = versionParsen(aktuelle);
  const n = versionParsen(neueste);
  if (!a || !n) return false;
  return versionVergleich(n, a) > 0;
}
