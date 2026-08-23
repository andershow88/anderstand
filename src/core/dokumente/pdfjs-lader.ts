// pdfjs zentral laden: im Browser MUSS der Worker registriert sein (sonst wirft
// getDocument sofort „No GlobalWorkerOptions.workerSrc specified"); unter Node (Tests)
// nimmt pdfjs seinen eigenen Pfad. Fehler werden auf deutsche Meldungen abgebildet.
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.mjs?url";

type Pdfjs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let modul: Promise<Pdfjs> | null = null;

export function pdfjsLaden(): Promise<Pdfjs> {
  modul ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
    if (typeof window !== "undefined" && !pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    return pdfjs;
  });
  return modul;
}

/** pdfjs-Ausnahmen (englisch) in verständliche deutsche Fehler übersetzen. */
export function pdfjsFehler(fehler: unknown): Error {
  const name = (fehler as { name?: string } | null)?.name ?? "";
  if (name === "PasswordException") {
    return new Error(
      "Das PDF ist verschlüsselt – bitte zuerst mit dem Entschlüsseln-Werkzeug öffnen.",
    );
  }
  if (name === "InvalidPDFException" || name === "FormatError") {
    return new Error("Die Datei ist kein lesbares PDF.");
  }
  return new Error("Das PDF konnte nicht gelesen werden.");
}
