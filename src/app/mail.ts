// Mail-Service (6.5): Import + KI-Aktionen. Mail-Inhalte gehen NIE an Websuche-Modelle;
// die KI-Antworten werden bewusst nicht gespeichert (wie die Referenz).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { appDatenbank } from "./datenbank";
import { appSettings } from "./datenbank";
import { chatProviderMitProtokoll } from "./ki";
import { modelleRepository } from "./modelle";
import {
  ANWEISUNG_ZUSAMMENFASSEN,
  MAIL_SYSTEMPROMPT,
  anweisungAntwortentwurf,
  anweisungAufgaben,
  anweisungFreieAnalyse,
  baueMailKontext,
} from "@/core/mail/kontext";
import { msgParsen } from "@/core/mail/msg-import";
import { chatKomplett } from "@/core/provider/chat";
import { MailRepository } from "@/db/repositories/mail";
import type { MailRow } from "@/db/schema";

let repo: MailRepository | undefined;

export function mailRepository(): MailRepository {
  repo ??= new MailRepository(appDatenbank());
  return repo;
}

export const MAILS_KEY = ["mails"] as const;
export const NUTZERNAME_KEY = "nutzer.name";

/** Anzeigename des Nutzers (für „meine Aufgaben" und die Unterschrift im Antwortentwurf). */
export async function nutzerName(): Promise<string> {
  const wert = await appSettings()
    .get(NUTZERNAME_KEY)
    .catch(() => null);
  return wert?.trim() ?? "";
}

export function useNutzerName() {
  return useQuery({
    queryKey: ["settings", NUTZERNAME_KEY],
    queryFn: nutzerName,
  });
}

export function useNutzerNameSetzen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => appSettings().set(NUTZERNAME_KEY, name.trim()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", NUTZERNAME_KEY] }),
  });
}

export function useMails() {
  return useQuery({ queryKey: MAILS_KEY, queryFn: () => mailRepository().liste() });
}

export interface ImportErgebnis {
  importiert: number;
  fehler: string[];
}

/** Importiert mehrere .msg-Dateien; eine fehlerhafte Datei bricht die übrigen nicht ab. */
export async function msgImportieren(
  dateien: { name: string; bytes: Uint8Array }[],
): Promise<ImportErgebnis> {
  const fehler: string[] = [];
  let importiert = 0;
  for (const datei of dateien.slice(0, 20)) {
    try {
      await mailRepository().importieren(msgParsen(datei.name, datei.bytes));
      importiert += 1;
    } catch (f) {
      fehler.push(f instanceof Error ? f.message : `„${datei.name}" konnte nicht gelesen werden.`);
    }
  }
  return { importiert, fehler };
}

export function useMailMutationen() {
  const queryClient = useQueryClient();
  const invalidieren = () => queryClient.invalidateQueries({ queryKey: MAILS_KEY });
  const status = useMutation({
    mutationFn: ({ id, status }: { id: number; status: "offen" | "erledigt" }) =>
      mailRepository().setzeStatus(id, status),
    onSuccess: invalidieren,
  });
  const wichtig = useMutation({
    mutationFn: ({ id, wichtig }: { id: number; wichtig: boolean }) =>
      mailRepository().setzeWichtig(id, wichtig),
    onSuccess: invalidieren,
  });
  const loeschen = useMutation({
    mutationFn: (id: number) => mailRepository().loeschen(id),
    onSuccess: invalidieren,
  });
  return { status, wichtig, loeschen };
}

/** Aktives Textmodell OHNE Websuche (Vertraulichkeit: Mail-Inhalte nie ins Web). */
async function mailModell(): Promise<{ modell: string; provider: string }> {
  const alle = await modelleRepository().liste("text");
  const erlaubt = alle.find((m) => m.aktiv && !m.websuche);
  if (!erlaubt) {
    throw new Error(
      "Kein geeignetes Modell: Für den Mailassistenten braucht es ein aktives Textmodell ohne Websuche.",
    );
  }
  return { modell: erlaubt.technischerName, provider: erlaubt.provider };
}

export type MailAktion =
  | { art: "zusammenfassen" }
  | { art: "aufgaben" }
  | { art: "analyse"; aufgabe: string }
  | { art: "antwort"; ton: string; extra?: string };

/** Führt eine KI-Aktion auf einer Mail aus; liefert Markdown (bzw. den Antworttext). */
export async function mailKiAktion(mail: MailRow, aktion: MailAktion): Promise<string> {
  const { modell, provider: providerId } = await mailModell();
  const name = await nutzerName();
  const anweisung =
    aktion.art === "zusammenfassen"
      ? ANWEISUNG_ZUSAMMENFASSEN
      : aktion.art === "aufgaben"
        ? anweisungAufgaben(name)
        : aktion.art === "analyse"
          ? anweisungFreieAnalyse(aktion.aufgabe)
          : anweisungAntwortentwurf(aktion.ton, name || undefined, aktion.extra);
  const kontext = baueMailKontext({
    betreff: mail.betreff,
    absenderName: mail.absenderName,
    absenderAdresse: mail.absenderAdresse,
    an: mail.an,
    cc: mail.cc,
    empfangenAm: mail.empfangenAm,
    prioritaet: mail.prioritaet,
    inhalt: mail.inhalt,
    anhaenge: JSON.parse(mail.anhaenge) as { name: string; groesseBytes: number }[],
  });
  const provider = chatProviderMitProtokoll(providerId, "mail");
  const ergebnis = await chatKomplett(
    provider,
    [
      { rolle: "system", inhalt: MAIL_SYSTEMPROMPT },
      { rolle: "user", inhalt: `${anweisung}\n\n${kontext}` },
    ],
    { modell },
  );
  return ergebnis.text;
}
