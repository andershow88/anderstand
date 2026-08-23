// Mailassistent (6.5): .msg-Import, Liste/Detail, Zusammenfassung, Aufgaben, Antwortentwurf.
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckIcon,
  CopyIcon,
  Loader2Icon,
  MailIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/chat/markdown";
import {
  MAILS_KEY,
  mailKiAktion,
  mailRepository,
  msgImportieren,
  useMailMutationen,
  useMails,
  useNutzerName,
  useNutzerNameSetzen,
  type MailAktion,
} from "@/app/mail";
import type { MailRow } from "@/db/schema";

function datumKurz(datum: Date | null): string {
  if (!datum) return "–";
  return `${datum.toLocaleDateString("de-DE")} ${datum.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`;
}

export function MailScreen() {
  const queryClient = useQueryClient();
  const mails = useMails();
  const { status, wichtig, loeschen } = useMailMutationen();
  const nutzerName = useNutzerName();
  const nutzerNameSetzen = useNutzerNameSetzen();

  const [gewaehlt, setGewaehlt] = useState<number | null>(null);
  const [filter, setFilter] = useState<"alle" | "offen" | "erledigt" | "wichtig">("alle");
  const [suche, setSuche] = useState("");
  const [kiErgebnis, setKiErgebnis] = useState<string | null>(null);
  const [kiLaeuft, setKiLaeuft] = useState(false);
  const [freieAufgabe, setFreieAufgabe] = useState("");
  const [ton, setTon] = useState("sachlich");
  const [antwortVorgabe, setAntwortVorgabe] = useState("");
  const [antwortText, setAntwortText] = useState("");
  const [nameEingabe, setNameEingabe] = useState<string | null>(null);
  const [loeschenOffen, setLoeschenOffen] = useState(false);
  const dateiWahl = useRef<HTMLInputElement>(null);

  const gefiltert = (mails.data ?? []).filter((m) => {
    if (filter === "offen" && m.status !== "offen") return false;
    if (filter === "erledigt" && m.status !== "erledigt") return false;
    if (filter === "wichtig" && !m.wichtig) return false;
    if (suche.trim()) {
      const s = suche.toLowerCase();
      return (
        m.betreff.toLowerCase().includes(s) ||
        m.absenderName.toLowerCase().includes(s) ||
        m.absenderAdresse.toLowerCase().includes(s)
      );
    }
    return true;
  });
  const mail = (mails.data ?? []).find((m) => m.id === gewaehlt) ?? null;

  async function importieren(dateien: FileList | File[]) {
    const msg = Array.from(dateien).filter((f) => /\.msg$/i.test(f.name));
    if (msg.length === 0) {
      toast.error("Bitte .msg-Dateien auswählen (Outlook-Nachrichten).");
      return;
    }
    const gelesen = await Promise.all(
      msg.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
    );
    const ergebnis = await msgImportieren(gelesen);
    if (ergebnis.importiert > 0) {
      toast.success(
        ergebnis.importiert === 1
          ? "1 Mail importiert."
          : `${ergebnis.importiert} Mails importiert.`,
      );
    }
    for (const fehler of ergebnis.fehler) toast.error(fehler);
    await queryClient.invalidateQueries({ queryKey: MAILS_KEY });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    void importieren(event.dataTransfer.files);
  }

  async function mailWaehlen(m: MailRow) {
    setGewaehlt(m.id);
    setKiErgebnis(null);
    setAntwortText("");
    if (!m.gelesen) {
      await mailRepository().setzeGelesen(m.id);
      await queryClient.invalidateQueries({ queryKey: MAILS_KEY });
    }
  }

  async function kiAusfuehren(aktion: MailAktion, nameDirekt?: string) {
    if (!mail) return;
    if (aktion.art === "aufgaben" && !nutzerName.data && !nameDirekt) {
      setNameEingabe("");
      return;
    }
    setKiLaeuft(true);
    setKiErgebnis(null);
    try {
      const text = await mailKiAktion(mail, aktion, nameDirekt);
      if (aktion.art === "antwort") setAntwortText(text);
      else setKiErgebnis(text);
    } catch (fehler) {
      toast.error(fehler instanceof Error ? fehler.message : "KI-Aktion fehlgeschlagen.");
    } finally {
      setKiLaeuft(false);
    }
  }

  const anhaenge = mail
    ? (JSON.parse(mail.anhaenge) as { name: string; groesseBytes: number }[])
    : [];

  return (
    <div className="flex min-h-0 flex-1" onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
      <aside className="flex w-80 shrink-0 flex-col border-r">
        <div className="flex flex-col gap-2 border-b p-3">
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => dateiWahl.current?.click()}>
              <UploadIcon /> .msg importieren
            </Button>
            <input
              ref={dateiWahl}
              type="file"
              accept=".msg"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void importieren(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          <Input
            className="select-text"
            placeholder="Suchen…"
            aria-label="Mails durchsuchen"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
          />
          <Select value={filter} onValueChange={(f) => setFilter(f as typeof filter)}>
            <SelectTrigger aria-label="Filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="alle">Alle</SelectItem>
              <SelectItem value="offen">Offen</SelectItem>
              <SelectItem value="erledigt">Erledigt</SelectItem>
              <SelectItem value="wichtig">Wichtig</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {gefiltert.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Keine Mails – ziehe .msg-Dateien hierher oder nutze den Import-Button.
            </p>
          ) : (
            <ul>
              {gefiltert.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className={`flex w-full flex-col gap-0.5 border-b px-3 py-2 text-left hover:bg-accent/40 ${gewaehlt === m.id ? "bg-accent/60" : ""}`}
                    onClick={() => void mailWaehlen(m)}
                  >
                    <span className="flex items-center gap-1.5">
                      {!m.gelesen && <span className="size-1.5 rounded-full bg-primary" />}
                      {m.wichtig && <StarIcon className="size-3 fill-amber-500 text-amber-500" />}
                      <span
                        className={`min-w-0 flex-1 truncate text-sm ${m.gelesen ? "" : "font-semibold"}`}
                      >
                        {m.betreff}
                      </span>
                    </span>
                    <span className="flex justify-between text-xs text-muted-foreground">
                      <span className="truncate">{m.absenderName || m.absenderAdresse}</span>
                      <span className="shrink-0">{datumKurz(m.empfangenAm)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <section className="min-h-0 flex-1 overflow-y-auto">
        {!mail ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <MailIcon className="size-8" />
            <p className="text-sm">Wähle eine Mail aus der Liste.</p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
            <header className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <h1 className="text-lg font-semibold">{mail.betreff}</h1>
                <div className="flex shrink-0 gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-pressed={mail.wichtig}
                    aria-label="Als wichtig markieren"
                    onClick={() => wichtig.mutate({ id: mail.id, wichtig: !mail.wichtig })}
                  >
                    <StarIcon
                      className={mail.wichtig ? "fill-amber-500 text-amber-500" : undefined}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={
                      mail.status === "offen" ? "Als erledigt markieren" : "Wieder öffnen"
                    }
                    title={mail.status === "offen" ? "Als erledigt markieren" : "Wieder öffnen"}
                    onClick={() =>
                      status.mutate({
                        id: mail.id,
                        status: mail.status === "offen" ? "erledigt" : "offen",
                      })
                    }
                  >
                    <CheckIcon
                      className={mail.status === "erledigt" ? "text-green-600" : undefined}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Mail löschen"
                    onClick={() => setLoeschenOffen(true)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Von {mail.absenderName} &lt;{mail.absenderAdresse}&gt; ·{" "}
                {datumKurz(mail.empfangenAm)}
                {mail.prioritaet !== "normal" && (
                  <Badge variant="secondary" className="ml-2">
                    Priorität {mail.prioritaet}
                  </Badge>
                )}
              </p>
              {mail.an && <p className="text-xs text-muted-foreground">An: {mail.an}</p>}
              {mail.cc && <p className="text-xs text-muted-foreground">Cc: {mail.cc}</p>}
              {anhaenge.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Anhänge (nur Metadaten):{" "}
                  {anhaenge
                    .map((a) => `${a.name} (${Math.max(1, Math.round(a.groesseBytes / 1024))} KB)`)
                    .join(", ")}
                </p>
              )}
            </header>

            <pre className="rounded-lg border bg-card p-4 text-sm whitespace-pre-wrap select-text">
              {mail.inhalt}
            </pre>

            <div className="rounded-lg border bg-muted/20 p-4">
              <p className="pb-2 text-sm font-medium">Bütti fragen</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={kiLaeuft}
                  onClick={() => void kiAusfuehren({ art: "zusammenfassen" })}
                >
                  Zusammenfassen &amp; erklären
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={kiLaeuft}
                  onClick={() => void kiAusfuehren({ art: "aufgaben" })}
                >
                  Was sind meine Aufgaben?
                </Button>
              </div>
              {nameEingabe !== null && (
                <div className="flex gap-2 pt-2">
                  <Input
                    className="w-56 select-text"
                    placeholder="Dein Name (für die Aufgaben-Suche)"
                    aria-label="Dein Name"
                    value={nameEingabe}
                    onChange={(e) => setNameEingabe(e.target.value)}
                  />
                  <Button
                    size="sm"
                    disabled={!nameEingabe.trim()}
                    onClick={() => {
                      // Erst speichern (und den Query aktualisieren), dann die Aufgaben-Suche
                      void nutzerNameSetzen
                        .mutateAsync(nameEingabe)
                        .then(() => {
                          setNameEingabe(null);
                          return kiAusfuehren({ art: "aufgaben" }, nameEingabe);
                        })
                        .catch(() =>
                          toast.error(
                            "Name konnte nicht gespeichert werden – bitte erneut versuchen.",
                          ),
                        );
                    }}
                  >
                    Speichern
                  </Button>
                </div>
              )}
              <div className="flex gap-2 pt-2">
                <Input
                  className="select-text"
                  maxLength={1000}
                  placeholder="Freie Analyse, z. B. „Welche Fristen stehen drin?“"
                  aria-label="Freie Analyse"
                  value={freieAufgabe}
                  onChange={(e) => setFreieAufgabe(e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={kiLaeuft || !freieAufgabe.trim()}
                  onClick={() => void kiAusfuehren({ art: "analyse", aufgabe: freieAufgabe })}
                >
                  Analysieren
                </Button>
              </div>
              {kiLaeuft && (
                <p className="flex items-center gap-2 pt-3 text-sm text-muted-foreground">
                  <Loader2Icon className="size-4 animate-spin" /> Bütti denkt nach…
                </p>
              )}
              {kiErgebnis && (
                <div className="mt-3 rounded border bg-card p-3">
                  <Markdown inhalt={kiErgebnis} />
                  <p className="pt-2 text-[10px] text-muted-foreground">
                    KI-Ergebnisse können Fehler enthalten und werden nicht gespeichert.
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-lg border bg-muted/20 p-4">
              <p className="pb-2 text-sm font-medium">Antwortentwurf</p>
              <div className="flex flex-wrap gap-2">
                <Select value={ton} onValueChange={setTon}>
                  <SelectTrigger className="w-36" aria-label="Tonalität">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sachlich">Sachlich</SelectItem>
                    <SelectItem value="freundlich">Freundlich</SelectItem>
                    <SelectItem value="kurz">Kurz</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  className="min-w-48 flex-1 select-text"
                  maxLength={400}
                  placeholder="Optionale Vorgabe, z. B. „Termin nächste Woche vorschlagen“"
                  aria-label="Vorgabe für die Antwort"
                  value={antwortVorgabe}
                  onChange={(e) => setAntwortVorgabe(e.target.value)}
                />
                <Button
                  size="sm"
                  disabled={kiLaeuft}
                  onClick={() =>
                    void kiAusfuehren({ art: "antwort", ton, extra: antwortVorgabe || undefined })
                  }
                >
                  Entwurf generieren
                </Button>
              </div>
              {antwortText && (
                <div className="flex flex-col gap-2 pt-3">
                  <Textarea
                    className="min-h-40 select-text"
                    aria-label="Antwortentwurf"
                    value={antwortText}
                    onChange={(e) => setAntwortText(e.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    className="self-start"
                    onClick={() => {
                      void navigator.clipboard.writeText(antwortText);
                      toast.success(
                        "Entwurf kopiert – zum Versenden in dein Mailprogramm einfügen.",
                      );
                    }}
                  >
                    <CopyIcon /> In die Zwischenablage
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <AlertDialog open={loeschenOffen} onOpenChange={setLoeschenOffen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mail löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{mail?.betreff}“ wird aus Anderstand entfernt. Die Originaldatei bleibt unberührt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (mail) loeschen.mutate(mail.id);
                setGewaehlt(null);
              }}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
