import { describe, expect, it } from "vitest";
import { md5Hex } from "./md5";

describe("md5Hex (RFC-1321-Testvektoren)", () => {
  it("liefert die offiziellen Vektoren", () => {
    expect(md5Hex("")).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(md5Hex("a")).toBe("0cc175b9c0f1b6a831c399e269772661");
    expect(md5Hex("abc")).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(md5Hex("message digest")).toBe("f96b697d7cb7938d525a2f31aaf161d0");
    expect(md5Hex("abcdefghijklmnopqrstuvwxyz")).toBe("c3fcd3d76192e4007dfb496cca67e13b");
    expect(md5Hex("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789")).toBe(
      "d174ab98d277d9f5a5611c2c9f419d9f",
    );
    expect(
      md5Hex("12345678901234567890123456789012345678901234567890123456789012345678901234567890"),
    ).toBe("57edf4a22be3c955ac49da2e2107b67a");
  });

  it("verarbeitet Bytes und Blockgrenzen (55/56/64 Bytes)", () => {
    expect(md5Hex(new Uint8Array([0x61, 0x62, 0x63]))).toBe(md5Hex("abc"));
    for (const n of [55, 56, 63, 64, 65, 128]) {
      expect(md5Hex("x".repeat(n))).toHaveLength(32);
    }
  });
});
