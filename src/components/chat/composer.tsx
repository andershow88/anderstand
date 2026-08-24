import {
  ArrowUpIcon,
  CameraIcon,
  GlobeIcon,
  MicIcon,
  PaperclipIcon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { diktatStarten, type DiktatSitzung } from "@/lib/diktat";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { ModellPicker } from "./modell-picker";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAktiveTextmodelle, useStandardModell } from "@/app/modelle";
import { pruefeAnzahl } from "@/core/anhaenge/bilder";
import { bildVorbereiten, screenshotAufnehmen, type NeuerBildAnhang } from "@/lib/anhaenge";
import { usePrompts } from "@/app/prompts";
import { useQuery } from "@tanstack/react-query";
import { appSettings } from "@/app/datenbank";
import {
  DATENSCHUTZ_KEY,
  pruefeSensibleDaten,
  prueferAktiv,
  type Befund,
} from "@/core/datenschutz/pruefer";
import { passtZurEingabe } from "@/core/prompts/vorlagen";

/** Eingabezeile des Chats: Enter sendet, Shift+Enter bricht um; Stopp während des Streamens. */
export function Composer({
  laeuft,
  onSenden,
  onStopp,
  autoFokus = true,
  anhaengeErlaubt = true,
  websucheErlaubt = true,
}: {
  laeuft: boolean;
  onSenden: (text: string, bilder: NeuerBildAnhang[], websuche: boolean) => Promise<unknown>;
  onStopp: () => void;
  autoFokus?: boolean;
  /** Screens ohne Bild-Support (Dokumente, URL, Witz, Wissensbasis) schalten das ab. */
  anhaengeErlaubt?: boolean;
  websucheErlaubt?: boolean;
}) {
  const [text, setText] = useState("");
  const [bilder, setBilder] = useState<NeuerBildAnhang[]>([]);
  const [websuche, setWebsuche] = useState(false);
  const [warnung, setWarnung] = useState<Befund[] | null>(null);
  const pruefer = useQuery({
    queryKey: ["settings", DATENSCHUTZ_KEY],
    queryFn: () =>
      appSettings()
        .get(DATENSCHUTZ_KEY)
        .catch(() => null),
  });
  const [anhangFehler, setAnhangFehler] = useState<string | null>(null);
  const [diktatAktiv, setDiktatAktiv] = useState(false);
  const [diktatStartetAnzeige, setDiktatStartetAnzeige] = useState(false);
  const diktatSitzung = useRef<DiktatSitzung | null>(null);
  const diktatStartet = useRef(false);
  const montiert = useRef(true);
  const diktatBasis = useRef("");
  const feld = useRef<HTMLTextAreaElement>(null);
  const dateiWahl = useRef<HTMLInputElement>(null);
  const feldId = useId();

  // Vision-Gating: Anhänge nur, wenn das gewählte Modell Bilder versteht (Merkuly v7.04)
  const modelle = useAktiveTextmodelle();
  const standard = useStandardModell();
  const modell =
    (modelle.data ?? []).find((m) => String(m.id) === standard.data) ??
    (modelle.data ?? []).find((m) => m.technischerName === standard.data) ??
    (modelle.data ?? [])[0];
  const websucheMoeglich = (modell?.websuche ?? false) && websucheErlaubt;
  // Abgeleitet statt State-Reset: Der Schalter darf einen Modellwechsel nicht überleben,
  // sonst ginge die Anfrage mit fremdem Modellnamen an die OpenAI-Responses-API.
  const websucheAktiv = websuche && websucheMoeglich;
  const visionAktiv = (modell?.vision ?? false) && !websucheAktiv && anhaengeErlaubt;

  // /-Schnellzugriff auf Prompt-Vorlagen (1.8)
  const prompts = usePrompts();
  const schraegstrich = text.startsWith("/");
  const vorlagen = schraegstrich
    ? (prompts.data ?? []).filter((p) => passtZurEingabe(p.name, text)).slice(0, 6)
    : [];

  function vorlageEinfuegen(inhalt: string) {
    setText(inhalt);
    feld.current?.focus();
  }

  async function bilderAufnehmen(dateien: { name: string; bytes: Uint8Array }[]) {
    setAnhangFehler(null);
    const zuViel = pruefeAnzahl(bilder.length, dateien.length);
    if (zuViel) {
      setAnhangFehler(zuViel);
      return;
    }
    try {
      const neue = await Promise.all(dateien.map((d) => bildVorbereiten(d.name, d.bytes)));
      setBilder((alt) => [...alt, ...neue]);
    } catch (fehler) {
      setAnhangFehler(
        fehler instanceof Error ? fehler.message : "Bild konnte nicht gelesen werden.",
      );
    }
  }

  async function dateienVerarbeiten(liste: FileList | File[]) {
    const dateien = await Promise.all(
      Array.from(liste)
        .filter((f) => f.type.startsWith("image/") || f.name.match(/\.(png|jpe?g|webp)$/i))
        .map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
    );
    if (dateien.length > 0) await bilderAufnehmen(dateien);
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const bilderImPaste = Array.from(event.clipboardData.items)
      .filter((i) => i.kind === "file" && i.type.startsWith("image/"))
      .map((i) => i.getAsFile())
      .filter((f): f is File => f !== null);
    if (bilderImPaste.length > 0 && visionAktiv) {
      event.preventDefault();
      void dateienVerarbeiten(bilderImPaste);
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    if (visionAktiv) void dateienVerarbeiten(event.dataTransfer.files);
  }

  async function screenshot() {
    setAnhangFehler(null);
    try {
      const bytes = await screenshotAufnehmen();
      if (bytes) await bilderAufnehmen([{ name: "bildschirmfoto.png", bytes }]);
    } catch (fehler) {
      setAnhangFehler(
        fehler instanceof Error ? fehler.message : "Bildschirmaufnahme fehlgeschlagen.",
      );
    }
  }

  async function wirklichSenden() {
    // Laufendes Diktat darf nicht in die geleerte Eingabe nachlaufen
    await diktatBeenden();
    const inhalt = text.trim();
    const mitgeben = websucheAktiv ? [] : bilder;
    setWarnung(null);
    setText("");
    setBilder([]);
    feld.current?.focus();
    try {
      await onSenden(inhalt, mitgeben, websucheAktiv);
    } catch {
      // Der Screen zeigt den Fehler an – die Eingabe darf dabei nicht verloren gehen
      setText(inhalt);
      setBilder(mitgeben);
    }
  }

  function senden() {
    const inhalt = text.trim();
    if (!inhalt || laeuft) return;
    // Datenschutz-Prüfer (1.9): Hinweis vor dem Senden, abschaltbar in den Einstellungen
    if (prueferAktiv(pruefer.data ?? null)) {
      const befunde = pruefeSensibleDaten(inhalt);
      if (befunde.length > 0) {
        setWarnung(befunde);
        return;
      }
    }
    void wirklichSenden();
  }

  /** Diktat idempotent beenden – Mikrofon nie über die Eingabe hinaus offen lassen. */
  async function diktatBeenden() {
    const sitzung = diktatSitzung.current;
    diktatSitzung.current = null;
    setDiktatAktiv(false);
    if (sitzung) await sitzung.stopp();
  }

  // Screen-Wechsel während des Diktats (auch während des asynchronen Starts): Erkennung
  // und Mikrofon freigeben
  useEffect(() => {
    montiert.current = true;
    return () => {
      montiert.current = false;
      const sitzung = diktatSitzung.current;
      diktatSitzung.current = null;
      if (sitzung) void sitzung.stopp();
    };
  }, []);

  async function diktatUmschalten() {
    if (diktatSitzung.current) {
      await diktatBeenden();
      return;
    }
    if (diktatStartet.current) return; // Start läuft bereits (SDK laden, Token, Mikrofon)
    diktatStartet.current = true;
    setDiktatStartetAnzeige(true);
    try {
      diktatBasis.current = text ? `${text.trimEnd()} ` : "";
      const sitzung = await diktatStarten(
        (zwischenstand) => {
          if (montiert.current) setText(`${diktatBasis.current}${zwischenstand}`);
        },
        (erkannt) => {
          diktatBasis.current += erkannt;
          if (montiert.current) setText(diktatBasis.current);
        },
        (meldung) => {
          toast.error(meldung);
          diktatSitzung.current = null;
          if (montiert.current) setDiktatAktiv(false);
        },
      );
      // Zwischenzeitlich unmontiert oder erneut geklickt? Dann sofort wieder schließen.
      if (!montiert.current || diktatSitzung.current) {
        void sitzung.stopp();
        return;
      }
      diktatSitzung.current = sitzung;
      setDiktatAktiv(true);
    } catch (fehler) {
      toast.error(fehler instanceof Error ? fehler.message : "Diktat konnte nicht starten.");
    } finally {
      diktatStartet.current = false;
      if (montiert.current) setDiktatStartetAnzeige(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (schraegstrich && vorlagen.length > 0 && event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      vorlageEinfuegen(vorlagen[0].inhalt);
      return;
    }
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.nativeEvent.keyCode !== 229
    ) {
      event.preventDefault();
      senden();
    }
  }

  return (
    <div
      className="border-t bg-background px-6 py-3"
      onDrop={onDrop}
      onDragOver={(e) => e.preventDefault()}
    >
      {bilder.length > 0 && (
        <ul className="flex gap-2 pb-2" aria-label="Bild-Anhänge">
          {bilder.map((b, i) => (
            <li key={i} className="relative">
              <img
                src={`data:${b.mime};base64,${b.base64}`}
                alt={b.dateiname}
                className="h-14 w-14 rounded-md border object-cover"
              />
              <Button
                variant="secondary"
                size="icon-xs"
                aria-label={`${b.dateiname} entfernen`}
                className="absolute -top-1.5 -right-1.5 size-4 rounded-full"
                onClick={() => setBilder((alt) => alt.filter((_, j) => j !== i))}
              >
                <XIcon className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {warnung && (
        <div
          role="alertdialog"
          aria-label="Hinweis auf sensible Daten"
          className="mb-2 flex flex-col gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2"
        >
          <p className="text-sm">
            Die Nachricht enthält möglicherweise sensible Daten:{" "}
            <strong>{warnung.map((b) => b.kategorie).join(", ")}</strong>. Sie würde an den
            KI-Anbieter übertragen.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setWarnung(null)}>
              Bearbeiten
            </Button>
            <Button size="sm" onClick={() => void wirklichSenden()}>
              Trotzdem senden
            </Button>
          </div>
        </div>
      )}
      {anhangFehler && (
        <p role="alert" className="pb-2 text-xs text-destructive">
          {anhangFehler}
        </p>
      )}
      {schraegstrich && vorlagen.length > 0 && (
        <ul
          className="mb-2 flex flex-col divide-y overflow-hidden rounded-lg border bg-popover shadow-sm"
          aria-label="Prompt-Vorlagen"
        >
          {vorlagen.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex w-full flex-col px-3 py-1.5 text-left hover:bg-accent"
                onClick={() => vorlageEinfuegen(p.inhalt)}
              >
                <span className="text-sm">
                  {p.name}
                  {i === 0 && <span className="ml-2 text-[10px] text-muted-foreground">Tab ⇥</span>}
                </span>
                <span className="truncate text-xs text-muted-foreground">{p.inhalt}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2 rounded-xl border bg-card px-3 py-2">
        <label htmlFor={feldId} className="sr-only">
          Nachricht an Bütti
        </label>
        <Textarea
          id={feldId}
          ref={feld}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder="Stelle Bütti deine Frage… (Enter sendet, Shift+Enter für neue Zeile)"
          rows={1}
          autoFocus={autoFokus}
          className="max-h-40 min-h-9 flex-1 resize-none border-0 bg-transparent p-1 shadow-none select-text focus-visible:ring-0 dark:bg-transparent"
        />
        {laeuft ? (
          <Button
            size="icon-sm"
            variant="destructive"
            aria-label="Antwort stoppen"
            onClick={onStopp}
          >
            <SquareIcon />
          </Button>
        ) : (
          <Button size="icon-sm" aria-label="Senden" disabled={!text.trim()} onClick={senden}>
            <ArrowUpIcon />
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2 pt-1.5 pl-1">
        <ModellPicker />
        <Button
          variant={diktatAktiv ? "secondary" : "ghost"}
          size="icon-sm"
          aria-pressed={diktatAktiv}
          aria-label={diktatAktiv ? "Diktat stoppen" : "Diktat starten"}
          title="Diktat (Azure Speech): gesprochenen Text einfügen"
          disabled={diktatStartetAnzeige}
          onClick={() => void diktatUmschalten()}
        >
          <MicIcon className={diktatAktiv ? "text-destructive" : undefined} />
        </Button>
        {websucheMoeglich && (
          <Button
            variant={websucheAktiv ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={websucheAktiv}
            aria-label="Websuche umschalten"
            disabled={bilder.length > 0}
            title={
              bilder.length > 0
                ? "Websuche ist mit Bild-Anhängen nicht möglich – entferne die Bilder zuerst."
                : "Websuche: aktuelle Informationen aus dem Web (ohne Bild-Anhänge)"
            }
            onClick={() => setWebsuche((w) => !w)}
          >
            <GlobeIcon /> Websuche
          </Button>
        )}
        {visionAktiv && (
          <>
            <input
              ref={dateiWahl}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void dateienVerarbeiten(e.target.files);
                e.target.value = "";
              }}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Bild anhängen"
              title="Bild anhängen (PNG, JPEG, WebP)"
              onClick={() => dateiWahl.current?.click()}
            >
              <PaperclipIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Bildschirmfoto an Bütti"
              title="Bildschirmbereich aufnehmen"
              onClick={() => void screenshot()}
            >
              <CameraIcon />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
