// Werkzeuge-Service (5.1–5.5): Brücke zu den Rust-Commands (OCR, qpdf/gs/soffice)
// und zur KI (Stichpunkte). Reine PDF-Logik liegt in core/werkzeuge.
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useQuery } from "@tanstack/react-query";
import { aktivesModell } from "./chat-service";
import { chatProviderMitProtokoll } from "./ki";
import { bytesZuBase64, base64ZuBytes } from "@/core/anhaenge/bilder";
import { chatKomplett } from "@/core/provider/chat";
import { stichpunkteAnfrage } from "@/core/werkzeuge/stichpunkte";
import type { OcrZeile } from "@/core/werkzeuge/durchsuchbar";

export interface WerkzeugStatus {
  qpdf: string | null;
  ghostscript: string | null;
  soffice: string | null;
}

/** Welche externen Werkzeuge installiert sind (für Hinweise in der UI). */
export function useExterneWerkzeuge() {
  return useQuery({
    queryKey: ["werkzeuge", "extern"],
    queryFn: () =>
      isTauri()
        ? invoke<WerkzeugStatus>("externe_werkzeuge_status")
        : { qpdf: null, ghostscript: null, soffice: null },
    staleTime: 60_000,
  });
}

/** Tauri lehnt mit dem rohen Fehler-String ab – als Error weiterreichen (deutsche Meldung). */
function alsFehler(fehler: unknown): Error {
  return fehler instanceof Error ? fehler : new Error(String(fehler));
}

export async function ocrErkennen(bildBytes: Uint8Array): Promise<OcrZeile[]> {
  return invoke<OcrZeile[]>("ocr_erkennen", { datenBase64: bytesZuBase64(bildBytes) }).catch(
    (f: unknown) => {
      throw alsFehler(f);
    },
  );
}

async function rustPdfCommand(
  command: string,
  bytes: Uint8Array,
  extra: Record<string, string> = {},
): Promise<Uint8Array> {
  const ergebnis = await invoke<string>(command, {
    datenBase64: bytesZuBase64(bytes),
    ...extra,
  }).catch((f: unknown) => {
    throw alsFehler(f);
  });
  return base64ZuBytes(ergebnis);
}

export const pdfVerschluesseln = (bytes: Uint8Array, passwort: string) =>
  rustPdfCommand("pdf_verschluesseln", bytes, { passwort });
export const pdfEntschluesseln = (bytes: Uint8Array, passwort: string) =>
  rustPdfCommand("pdf_entschluesseln", bytes, { passwort });
export const pdfKomprimieren = (bytes: Uint8Array) => rustPdfCommand("pdf_komprimieren", bytes);
export const officeZuPdf = (bytes: Uint8Array, endung: string) =>
  rustPdfCommand("office_zu_pdf", bytes, { endung });
export const pdfZuOffice = (bytes: Uint8Array, zielFormat: string) =>
  rustPdfCommand("pdf_zu_office", bytes, { zielFormat });
export const pdfZuPdfa = (bytes: Uint8Array) => rustPdfCommand("pdf_zu_pdfa", bytes);

/** KI-Stichpunkte (5.5): Referenz-Prompt, Antwort über den aktiven Chat-Provider. */
export async function kiStichpunkte(
  text: string,
  anweisung?: string,
): Promise<{ antwort: string; modell: string }> {
  const { technischerName: modell, provider: providerId } = await aktivesModell();
  const provider = chatProviderMitProtokoll(providerId, "dokument");
  const ergebnis = await chatKomplett(
    provider,
    [{ rolle: "user", inhalt: stichpunkteAnfrage(text, anweisung) }],
    { modell },
  );
  return { antwort: ergebnis.text, modell };
}
