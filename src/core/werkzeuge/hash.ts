// Hash-Werkzeug (5.5): Prüfsummen für Text und Dateien über WebCrypto.

export const HASH_ALGORITHMEN = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const;
export type HashAlgorithmus = (typeof HASH_ALGORITHMEN)[number];

export function bytesZuHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashBerechnen(
  daten: Uint8Array | string,
  algorithmus: HashAlgorithmus,
): Promise<string> {
  const bytes = typeof daten === "string" ? new TextEncoder().encode(daten) : daten;
  const digest = await crypto.subtle.digest(algorithmus, bytes as BufferSource);
  return bytesZuHex(digest);
}
