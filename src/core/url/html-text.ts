// HTML → Text für die URL-Analyse (2.3), Regeln aus Merkuly: script/style/noscript/svg
// entfernen, Tags strippen, Entities dekodieren, Whitespace glätten, 18.000-Zeichen-Cap.

export const MAX_URL_TEXT = 18_000;
export const MIN_URL_TEXT = 100;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  ndash: "–",
  mdash: "—",
  hellip: "…",
};

export function dekodiereEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dez: string) => String.fromCodePoint(Number(dez)))
    .replace(/&([a-zA-Z]+);/g, (voll, name: string) => ENTITIES[name] ?? voll);
}

export function titelAus(html: string): string {
  const treffer = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return treffer ? dekodiereEntities(treffer[1]).trim() : "";
}

export interface UrlText {
  titel: string;
  text: string;
  gekuerzt: boolean;
}

export function htmlZuText(html: string): UrlText {
  const titel = titelAus(html);
  let text = html.replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  text = text.replace(/<[^>]+>/g, " ");
  text = dekodiereEntities(text);
  text = text.replace(/\s+/g, " ").trim();
  const gekuerzt = text.length > MAX_URL_TEXT;
  if (gekuerzt) text = `${text.slice(0, MAX_URL_TEXT)}\n... (gekürzt)`;
  return { titel, text, gekuerzt };
}
