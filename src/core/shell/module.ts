// Modul-Register der App-Shell (UI-frei): Navigation, Befehlspalette und Start-Ziele
// speisen sich hieraus. Titel und Hinweise stammen aus Merkulys Startbildschirm (_AlphaStart).

export type ModulId =
  | "start"
  | "chat"
  | "dokumente"
  | "url"
  | "bildstudio"
  | "wissensbasis"
  | "werkzeuge"
  | "witz"
  | "mail"
  | "handelsregister"
  | "voice"
  | "auswertung"
  | "einstellungen"
  | "system";

export interface Modul {
  id: ModulId;
  titel: string;
  pfad: `/${string}`;
  /** start = Startbildschirm, modul = Hauptliste der Sidebar, unten = Fußbereich der Sidebar */
  gruppe: "start" | "modul" | "unten";
  /** Aufgabe aus docs/04-umsetzungsplan.md, mit der das Modul Funktion bekommt. */
  phase: string;
  beschreibung: string;
}

export const MODULE = [
  {
    id: "start",
    titel: "Start",
    pfad: "/",
    gruppe: "start",
    phase: "0.3",
    beschreibung: "Eingabekarte und Einstieg in alle Module.",
  },
  {
    id: "chat",
    titel: "Chat",
    pfad: "/chat",
    gruppe: "modul",
    phase: "1.2",
    beschreibung: "Frage an Bütti stellen, Texte umformulieren, Ideen sammeln.",
  },
  {
    id: "dokumente",
    titel: "Dokumente",
    pfad: "/dokumente",
    gruppe: "modul",
    phase: "2.2",
    beschreibung: "PDF / DOCX / TXT hochladen, zusammenfassen lassen, prüfen, übersetzen.",
  },
  {
    id: "url",
    titel: "URL",
    pfad: "/url",
    gruppe: "modul",
    phase: "2.3",
    beschreibung: "Webseite zusammenfassen, übersetzen oder gezielt befragen.",
  },
  {
    id: "bildstudio",
    titel: "Bildstudio",
    pfad: "/bildstudio",
    gruppe: "modul",
    phase: "3.1",
    beschreibung: "Beschreibung in ein generiertes Bild umwandeln, Bilder bearbeiten.",
  },
  {
    id: "wissensbasis",
    titel: "Wissensbasis",
    pfad: "/wissensbasis",
    gruppe: "modul",
    phase: "4.1",
    beschreibung:
      "Frage an deine Dokumente – Bütti findet relevante Stellen und nennt die Quellen.",
  },
  {
    id: "werkzeuge",
    titel: "Werkzeuge",
    pfad: "/werkzeuge",
    gruppe: "modul",
    phase: "5.1",
    beschreibung: "PDF-Werkzeuge: zusammenführen, aufteilen, verschlüsseln, konvertieren, OCR.",
  },
  {
    id: "witz",
    titel: "Witz des Tages",
    pfad: "/witz",
    gruppe: "modul",
    phase: "3.3",
    beschreibung: "Gib ein Thema ein – Bütti bastelt einen kurzen Witz daraus.",
  },
  {
    id: "mail",
    titel: "Mail",
    pfad: "/mail",
    gruppe: "modul",
    phase: "6.5",
    beschreibung: "Mails verstehen, Aufgaben erkennen, Antworten entwerfen.",
  },
  {
    id: "handelsregister",
    titel: "Handelsregister",
    pfad: "/handelsregister",
    gruppe: "modul",
    phase: "6.6",
    beschreibung: "Firmen suchen und Registerdaten einsehen (openregister).",
  },
  {
    id: "voice",
    titel: "Voice",
    pfad: "/voice",
    gruppe: "modul",
    phase: "6.1",
    beschreibung: "Vorlesen, Diktat, Stimmen klonen, Texte vertonen.",
  },
  {
    id: "auswertung",
    titel: "Auswertung",
    pfad: "/auswertung",
    gruppe: "unten",
    phase: "7.1",
    beschreibung: "Kosten, Tokens und Anfragen im Überblick.",
  },
  {
    id: "einstellungen",
    titel: "Einstellungen",
    pfad: "/einstellungen",
    gruppe: "unten",
    phase: "0.5",
    beschreibung: "Anbieter & Keys, Modelle, Prompts, Darstellung, Daten.",
  },
  {
    id: "system",
    titel: "System",
    pfad: "/system",
    gruppe: "unten",
    phase: "7.2",
    beschreibung: "Version, Datenbank, Logs, Backup und Updates.",
  },
] as const satisfies readonly Modul[];

/** Eintrag mit literalen Typen (Pfad-Union für den Router). */
export type ModulEintrag = (typeof MODULE)[number];
export type ModulPfad = ModulEintrag["pfad"];

export function modulNachId(id: ModulId): ModulEintrag {
  const modul = MODULE.find((m) => m.id === id);
  if (!modul) throw new Error(`Unbekanntes Modul: ${id}`);
  return modul;
}

export function modulNachPfad(pfad: string): ModulEintrag | undefined {
  return MODULE.find((m) => m.pfad === pfad);
}

/** Ziele der Start-Eingabekarte (docs/03 §2): wohin die erste Eingabe geht. */
export type ZielId = "chat" | "dokument" | "url" | "bild" | "wissensbasis" | "werkzeuge" | "witz";

export interface Ziel {
  id: ZielId;
  titel: string;
  hinweis: string;
  modul: ModulId;
  platzhalter: string;
  /** false: darf ohne Text losgehen (Merkuly springt bei Werkzeugen direkt zur Seite). */
  eingabeNoetig: boolean;
}

export const ZIELE: readonly Ziel[] = [
  {
    id: "chat",
    titel: "Normal chatten",
    hinweis: "Frage an Bütti stellen, Texte umformulieren, Ideen sammeln.",
    modul: "chat",
    platzhalter: "Stelle Bütti deine Frage…",
    eingabeNoetig: true,
  },
  {
    id: "dokument",
    titel: "Dokument analysieren",
    hinweis: "PDF / DOCX / TXT hochladen, zusammenfassen lassen, prüfen, übersetzen.",
    modul: "dokumente",
    platzhalter: "Was soll mit dem Dokument passieren?",
    eingabeNoetig: true,
  },
  {
    id: "url",
    titel: "URL-Analyse",
    hinweis: "Webseite zusammenfassen, übersetzen oder gezielt befragen.",
    modul: "url",
    platzhalter: "URL eingeben und optional eine Anweisung dazu",
    eingabeNoetig: true,
  },
  {
    id: "bild",
    titel: "Bild generieren",
    hinweis: "Beschreibung in ein generiertes Bild umwandeln.",
    modul: "bildstudio",
    platzhalter: "Beschreibe das Bild, das entstehen soll…",
    eingabeNoetig: true,
  },
  {
    id: "wissensbasis",
    titel: "Wissensbasis",
    hinweis:
      "Frage an deine Wissensbasis-Dokumente – Bütti findet relevante Stellen und nennt die Quellen.",
    modul: "wissensbasis",
    platzhalter: "Frage an deine Wissensbasis…",
    eingabeNoetig: true,
  },
  {
    id: "werkzeuge",
    titel: "Werkzeuge",
    hinweis: "PDF-Werkzeuge: zusammenführen, aufteilen, verschlüsseln, konvertieren, OCR.",
    modul: "werkzeuge",
    platzhalter: "Welches Werkzeug brauchst du?",
    eingabeNoetig: false,
  },
  {
    id: "witz",
    titel: "Witz des Tages",
    hinweis: "Gib ein Thema ein – Bütti bastelt einen kurzen Witz daraus.",
    modul: "witz",
    platzhalter: "Thema für den Witz…",
    eingabeNoetig: true,
  },
];

export const STANDARD_ZIEL: ZielId = "chat";

export function zielNachId(id: ZielId): Ziel {
  const ziel = ZIELE.find((z) => z.id === id);
  if (!ziel) throw new Error(`Unbekanntes Ziel: ${id}`);
  return ziel;
}
