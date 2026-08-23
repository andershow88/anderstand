// MD5 (RFC 1321) für das Hash-Werkzeug (5.5): WebCrypto bietet kein MD5, die
// Hash-Listen-Vergleiche der Referenz nutzen es aber. Nur Prüfsummen-Zweck,
// ausdrücklich KEINE Sicherheitsfunktion.

const S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14,
  20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6,
  10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const K = new Uint32Array(64);
for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32);

function rotl(x: number, c: number): number {
  return (x << c) | (x >>> (32 - c));
}

export function md5Hex(daten: Uint8Array | string): string {
  const eingabe = typeof daten === "string" ? new TextEncoder().encode(daten) : daten;
  // Padding: 0x80, Nullen, 64-Bit-Länge little-endian
  const bitLaenge = eingabe.length * 8;
  const gesamt = (Math.floor((eingabe.length + 8) / 64) + 1) * 64;
  const puffer = new Uint8Array(gesamt);
  puffer.set(eingabe);
  puffer[eingabe.length] = 0x80;
  const sicht = new DataView(puffer.buffer);
  sicht.setUint32(gesamt - 8, bitLaenge >>> 0, true);
  sicht.setUint32(gesamt - 4, Math.floor(bitLaenge / 2 ** 32), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const m = new Uint32Array(16);
  for (let block = 0; block < gesamt; block += 64) {
    for (let i = 0; i < 16; i++) m[i] = sicht.getUint32(block + i * 4, true);
    let [a, b, c, d] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const temp = d;
      d = c;
      c = b;
      b = (b + rotl((a + f + K[i] + m[g]) >>> 0, S[i])) >>> 0;
      a = temp;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const ausgabe = new Uint8Array(16);
  const aus = new DataView(ausgabe.buffer);
  aus.setUint32(0, a0, true);
  aus.setUint32(4, b0, true);
  aus.setUint32(8, c0, true);
  aus.setUint32(12, d0, true);
  return [...ausgabe].map((b) => b.toString(16).padStart(2, "0")).join("");
}
