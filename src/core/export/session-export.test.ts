import { describe, expect, it } from "vitest";
import {
  csvFeld,
  exportDateiname,
  exportiereCsv,
  exportiereJson,
  formatiereZeit,
} from "./session-export";
import type { MessageRow, SessionRow } from "@/db/schema";

const session: SessionRow = {
  id: 7,
  kanal: "chat",
  titel: "Testverlauf",
  erstelltAm: new Date("2026-08-23T10:00:00.000Z"),
  letzteDokIds: null,
  aktualisiertAm: new Date("2026-08-23T11:30:00.000Z"),
};

function nachricht(teil: Partial<MessageRow>): MessageRow {
  return {
    id: 1,
    sessionId: 7,
    rolle: "user",
    inhalt: "Hallo",
    modell: null,
    provider: null,
    tokensEingabe: null,
    tokensAusgabe: null,
    tokensCache: null,
    preisUsd: null,
    quellen: null,
    erstelltAm: new Date(2026, 7, 23, 12, 5, 9),
    ...teil,
  };
}

describe("Session-Export (Merkuly-Spike)", () => {
  it("JSON enthält den Spike-Feldsatz inklusive System-Nachrichten", () => {
    const json = JSON.parse(
      exportiereJson({
        session,
        nachrichten: [nachricht({ rolle: "system", inhalt: "Prompt" }), nachricht({ id: 2 })],
      }),
    );
    expect(json).toMatchObject({ id: 7, titel: "Testverlauf", kanal: "chat" });
    expect(json.messages).toHaveLength(2);
    expect(json.messages[0]).toMatchObject({ rolle: "system", text: "Prompt", modell: null });
    expect(json.messages[0].zeitpunkt).toMatch(/^2026-08-23T/);
  });

  it("CSV: BOM, Semikolon-Header, deutsches Datum, CRLF", () => {
    const csv = exportiereCsv({ session, nachrichten: [nachricht({})] });
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("Zeitpunkt;Rolle;Modell;Text");
    expect(csv).toContain("23.08.2026 12:05:09;user;;Hallo");
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("CSV-Quoting: Verdopplung, Umbrüche, Formel-Injection (= @ Tab, nicht -/+)", () => {
    expect(csvFeld('Er sagte "Hi"; ok')).toBe('"Er sagte ""Hi""; ok"');
    expect(csvFeld("Zeile1\nZeile2")).toBe('"Zeile1\nZeile2"');
    expect(csvFeld("=SUMME(A1)")).toBe("'=SUMME(A1)");
    expect(csvFeld("@cmd")).toBe("'@cmd");
    expect(csvFeld("-2 Grad")).toBe("-2 Grad");
    expect(csvFeld("+49")).toBe("+49");
  });

  it("Dateiname und Zeitformat folgen der Konvention", () => {
    const jetzt = new Date(2026, 7, 23, 9, 5);
    expect(exportDateiname(7, "csv", jetzt)).toBe("Anderstand_Session_7_20260823_0905.csv");
    expect(formatiereZeit(new Date(2026, 0, 2, 3, 4, 5))).toBe("02.01.2026 03:04:05");
  });
});
