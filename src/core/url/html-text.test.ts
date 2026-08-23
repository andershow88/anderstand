import { describe, expect, it } from "vitest";
import { htmlZuText, titelAus, MAX_URL_TEXT } from "./html-text";
import { urlAnfrageText, urlAnweisung } from "./aktionen";

describe("htmlZuText (2.3, Merkuly-Regeln)", () => {
  it("entfernt script/style/svg, strippt Tags und dekodiert Entities", () => {
    const html = `<html><head><title>M&uuml;nchen &amp; Umgebung</title>
      <style>body{color:red}</style><script>alert("x")</script></head>
      <body><h1>Willkommen</h1><p>Sch&ouml;ner   Text.</p><svg><rect/></svg></body></html>`;
    const { titel, text } = htmlZuText(html);
    expect(titel).toBe("München & Umgebung");
    expect(text).toContain("Willkommen Schöner Text.");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("color:red");
  });

  it("kürzt auf 18.000 Zeichen mit Hinweis", () => {
    const { text, gekuerzt } = htmlZuText(`<p>${"a".repeat(MAX_URL_TEXT + 100)}</p>`);
    expect(gekuerzt).toBe(true);
    expect(text.endsWith("... (gekürzt)")).toBe(true);
  });

  it("liest numerische Entities und leere Titel", () => {
    expect(titelAus("<title>&#x4d;&#252;</title>")).toBe("Mü");
    expect(titelAus("<p>ohne</p>")).toBe("");
  });
});

describe("URL-Aktionen (Merkuly-Wortlaut)", () => {
  it("baut die Anfrage mit Quelle und Anweisung", () => {
    const text = urlAnfrageText("frage", "Wer ist Autor?", "https://x.de", "Inhalt");
    expect(text).toContain("Beantworte folgende Frage");
    expect(text).toContain("Frage: Wer ist Autor?");
    expect(text).toContain("Quelle: https://x.de");
    expect(urlAnweisung("uebersetzen", "")).toContain("Zielsprache: Englisch");
    expect(urlAnweisung("fakten")).toContain("Markdown-Tabelle");
  });
});
