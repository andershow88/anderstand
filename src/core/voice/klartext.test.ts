import { describe, expect, it } from "vitest";
import { markdownZuKlartext } from "./klartext";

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
