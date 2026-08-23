import { describe, expect, it } from "vitest";
import { QR_VORLAGEN, qrMatrix } from "./qr";

describe("qrMatrix", () => {
  it("erzeugt eine quadratische Matrix mit Ruhezone und klemmt die Modulgröße", () => {
    const m = qrMatrix("https://example.org", { modulGroesse: 999 });
    expect(m.groesse).toBeGreaterThan(20);
    expect(m.module).toHaveLength(m.groesse);
    expect(m.module[0]).toHaveLength(m.groesse);
    expect(m.modulGroesse).toBe(50);
    expect(qrMatrix("x", { modulGroesse: 1 }).modulGroesse).toBe(5);
  });

  it("validiert Inhalt und Farbe", () => {
    expect(() => qrMatrix("  ")).toThrow(/Inhalt/);
    expect(() => qrMatrix("x".repeat(2001))).toThrow(/zu lang/);
    expect(qrMatrix("x", { farbe: "#00515A" }).farbe).toBe("#00515A");
    expect(qrMatrix("x", { farbe: "rot" }).farbe).toBe("#000000");
  });

  it("hat die Referenz-Vorlagen (WLAN, vCard, Termin …)", () => {
    expect(QR_VORLAGEN.map((v) => v.id)).toEqual([
      "url",
      "wifi",
      "tel",
      "mail",
      "vcard",
      "event",
      "geo",
      "text",
    ]);
  });
});
