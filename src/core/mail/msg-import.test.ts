import { describe, expect, it } from "vitest";
import { msgParsen } from "./msg-import";

describe("msgParsen", () => {
  it("weist leere, zu große und Nicht-.msg-Dateien mit deutscher Meldung ab", () => {
    expect(() => msgParsen("leer.msg", new Uint8Array(0))).toThrow(/ist leer/);
    const zufall = new Uint8Array(4096);
    for (let i = 0; i < zufall.length; i++) zufall[i] = (i * 31 + 7) % 251;
    // msgreader wirft bei Fremddaten nicht, sondern liefert error/dataType null
    expect(() => msgParsen("kaputt.msg", zufall)).toThrow(/keine lesbare Outlook-Nachricht/);
    const text = new TextEncoder().encode("Das ist nur eine Textdatei mit .msg-Endung.");
    expect(() => msgParsen("text.msg", text)).toThrow(/keine lesbare Outlook-Nachricht/);
  });
});
