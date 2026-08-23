import { describe, expect, it } from "vitest";
import { kuerzeAmSatzende, markdownZuKlartext } from "./klartext";

describe("markdownZuKlartext", () => {
  it("entfernt Formatierung und behält den Sprechtext", () => {
    const eingabe = [
      "# Überschrift",
      "",
      "Das ist **wichtig** und *betont*, siehe [die Doku](https://example.org).",
      "",
      "- Punkt eins",
      "- Punkt zwei",
      "",
      "> Ein Zitat",
    ].join("\n");
    const klartext = markdownZuKlartext(eingabe);
    expect(klartext).toContain("Überschrift");
    expect(klartext).toContain("Das ist wichtig und betont, siehe die Doku.");
    expect(klartext).toContain("Punkt eins");
    expect(klartext).toContain("Ein Zitat");
    expect(klartext).not.toMatch(/[#*[\]()>-]\s/);
    expect(klartext).not.toContain("https://");
  });

  it("ersetzt Codeblöcke durch einen Hinweis und entkleidet Inline-Code", () => {
    const klartext = markdownZuKlartext("Vorher\n```ts\nconst x = 1;\n```\nNachher mit `npm i`.");
    expect(klartext).toContain("Codebeispiel ausgelassen");
    expect(klartext).not.toContain("const x");
    expect(klartext).toContain("Nachher mit npm i.");
  });

  it("liest Tabellen als Aufzählung und entfernt Bilder und Trennlinien", () => {
    const klartext = markdownZuKlartext(
      "| Name | Wert |\n|---|---|\n| Alpha | 1 |\n\n---\n\n![Logo](bild.png)",
    );
    expect(klartext).toContain("Name, Wert");
    expect(klartext).toContain("Alpha, 1");
    expect(klartext).not.toContain("|");
    expect(klartext).not.toContain("bild.png");
  });
});

describe("kuerzeAmSatzende", () => {
  it("kürzt am letzten Satzende und lässt kurze Texte unangetastet", () => {
    expect(kuerzeAmSatzende("Kurzer Text.")).toBe("Kurzer Text.");
    const saetze = "Erster Satz. Zweiter Satz. ".repeat(300);
    const gekuerzt = kuerzeAmSatzende(saetze);
    expect(gekuerzt.length).toBeLessThanOrEqual(6000);
    expect(gekuerzt.endsWith(".")).toBe(true);
  });

  it("kürzt hart, wenn kein Satzende in der zweiten Hälfte liegt", () => {
    const ohnePunkte = "x".repeat(9000);
    expect(kuerzeAmSatzende(ohnePunkte)).toHaveLength(6000);
  });

  it("reduziert rohe URLs auf den Hostnamen", () => {
    expect(markdownZuKlartext("Siehe https://example.org/pfad?x=1 dazu.")).toBe(
      "Siehe example.org dazu.",
    );
  });
});
