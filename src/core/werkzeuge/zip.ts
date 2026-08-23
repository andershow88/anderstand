// Minimaler ZIP-Writer (STORE, ohne Kompression) für „PDF→Bilder (ZIP)" (5.1).
// PNGs sind bereits komprimiert – STORE ist hier die richtige Wahl und spart die Abhängigkeit.

const CRC_TABELLE = (() => {
  const tabelle = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabelle[n] = c >>> 0;
  }
  return tabelle;
})();

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const b of bytes) crc = CRC_TABELLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEintrag {
  name: string;
  bytes: Uint8Array;
}

/** Baut ein ZIP-Archiv (STORE) aus den Einträgen; Namen als UTF-8 (Flag-Bit 11). */
export function zipErstellen(eintraege: ZipEintrag[]): Uint8Array {
  if (eintraege.length === 0) throw new Error("Keine Dateien für das Archiv.");
  const kodierer = new TextEncoder();
  const teile: Uint8Array[] = [];
  const zentral: Uint8Array[] = [];
  let versatz = 0;

  for (const eintrag of eintraege) {
    const name = kodierer.encode(eintrag.name);
    const pruefsumme = crc32(eintrag.bytes);
    const lokal = new Uint8Array(30 + name.length);
    const l = new DataView(lokal.buffer);
    l.setUint32(0, 0x04034b50, true); // Local File Header
    l.setUint16(4, 20, true); // Version 2.0
    l.setUint16(6, 0x0800, true); // UTF-8-Namen
    l.setUint16(8, 0, true); // STORE
    l.setUint32(14, pruefsumme, true);
    l.setUint32(18, eintrag.bytes.length, true);
    l.setUint32(22, eintrag.bytes.length, true);
    l.setUint16(26, name.length, true);
    lokal.set(name, 30);
    teile.push(lokal, eintrag.bytes);

    const zentralEintrag = new Uint8Array(46 + name.length);
    const z = new DataView(zentralEintrag.buffer);
    z.setUint32(0, 0x02014b50, true); // Central Directory Header
    z.setUint16(4, 20, true);
    z.setUint16(6, 20, true);
    z.setUint16(8, 0x0800, true);
    z.setUint16(10, 0, true);
    z.setUint32(16, pruefsumme, true);
    z.setUint32(20, eintrag.bytes.length, true);
    z.setUint32(24, eintrag.bytes.length, true);
    z.setUint16(28, name.length, true);
    z.setUint32(42, versatz, true);
    zentralEintrag.set(name, 46);
    zentral.push(zentralEintrag);
    versatz += lokal.length + eintrag.bytes.length;
  }

  const zentralLaenge = zentral.reduce((s, t) => s + t.length, 0);
  const ende = new Uint8Array(22);
  const e = new DataView(ende.buffer);
  e.setUint32(0, 0x06054b50, true); // End of Central Directory
  e.setUint16(8, eintraege.length, true);
  e.setUint16(10, eintraege.length, true);
  e.setUint32(12, zentralLaenge, true);
  e.setUint32(16, versatz, true);

  const gesamt = versatz + zentralLaenge + 22;
  const archiv = new Uint8Array(gesamt);
  let pos = 0;
  for (const teil of [...teile, ...zentral, ende]) {
    archiv.set(teil, pos);
    pos += teil.length;
  }
  return archiv;
}
