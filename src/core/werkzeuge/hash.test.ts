import { describe, expect, it } from "vitest";
import { hashBerechnen } from "./hash";

describe("hashBerechnen", () => {
  it("liefert bekannte SHA-256-Prüfsummen als Hex", async () => {
    // Bekannter Vektor: SHA-256("abc")
    expect(await hashBerechnen("abc", "SHA-256")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(await hashBerechnen(new Uint8Array([0x61, 0x62, 0x63]), "SHA-256")).toBe(
      await hashBerechnen("abc", "SHA-256"),
    );
  });

  it("unterstützt SHA-1/384/512 mit korrekter Länge", async () => {
    expect(await hashBerechnen("abc", "SHA-1")).toHaveLength(40);
    expect(await hashBerechnen("abc", "SHA-384")).toHaveLength(96);
    expect(await hashBerechnen("abc", "SHA-512")).toHaveLength(128);
  });
});
