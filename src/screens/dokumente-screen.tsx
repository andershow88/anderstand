// Dokumente (2.2): Datei → Aktion → Analyse als Chat mit Folgefragen (Kanal „dokument").
import { useQueryClient } from "@tanstack/react-query";
import { FileTextIcon, Loader2Icon, UploadIcon } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Composer } from "@/components/chat/composer";
import { NachrichtenListe } from "@/components/chat/nachrichten-liste";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sendeNachricht } from "@/app/chat-service";
import { useChatStore } from "@/app/chat-store";
import { useEntwurfEinmal, useSessionRoute } from "@/app/session-route";
import { useNachrichten } from "@/app/verlaeufe";
import {
  DOKUMENT_AKTIONEN,
  dokumentAnfrageText,
  type DokumentAktion,
} from "@/core/dokumente/aktionen";
import { extrahiereText } from "@/core/dokumente/extraktion";

export function DokumenteScreen() {
  const queryClient = useQueryClient();
  const { sessionId, setSessionId } = useSessionRoute();
  const [aktion, setAktion] = useState<DokumentAktion>("zusammenfassen");
  const [extra, setExtra] = useState("");
  const [datei, setDatei] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [fehlerText, setFehlerText] = useState<string | null>(null);
  const dateiWahl = useRef<HTMLInputElement>(null);

  const nachrichten = useNachrichten(sessionId);
  const laufend = useChatStore((s) => s.laufend);
  const chatFehler = useChatStore((s) => s.fehler);
  const streamingHier = laufend && laufend.sessionId === sessionId;
  const aktionInfo = DOKUMENT_AKTIONEN.find((a) => a.id === aktion)!;

  // Start-Karte: Text wird zur Frage ans Dokument – die Datei wählt der Nutzer hier
  useEntwurfEinmal(sessionId, (text) => {
    setAktion("frage");
    setExtra(text);
  });

  async function dateiAufnehmen(f: File) {
    setFehlerText(null);
    setDatei({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    const f = event.dataTransfer.files[0];
    if (f) void dateiAufnehmen(f);
  }

  async function analysieren() {
    if (!datei) return;
    setBeschaeftigt(true);
    setFehlerText(null);
    try {
      const extraktion = await extrahiereText(datei.name, datei.bytes);
      const anfrage = dokumentAnfrageText(aktion, extra, datei.name, extraktion.text);
      const titel = `${datei.name} – ${aktionInfo.titel}`;
      const ergebnis = await sendeNachricht(
        queryClient,
        "dokument",
        null,
        anfrage,
        [],
        false,
        titel,
        setSessionId, // sofort umschalten: der Stream ist ab der ersten Antwort sichtbar
      );
      setSessionId(ergebnis.sessionId);
    } catch (fehler) {
      setFehlerText(fehler instanceof Error ? fehler.message : "Analyse fehlgeschlagen.");
    } finally {
      setBeschaeftigt(false);
    }
  }

  if (sessionId !== null) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <NachrichtenListe
            nachrichten={nachrichten.data ?? []}
            laufenderText={streamingHier ? (laufend?.text ?? "") : null}
          />
        </div>
        {chatFehler && (
          <p role="alert" className="border-t bg-destructive/10 px-6 py-2 text-sm text-destructive">
            {chatFehler}
          </p>
        )}
        <Composer
          laeuft={Boolean(streamingHier)}
          onSenden={(text) => sendeNachricht(queryClient, "dokument", sessionId, text)}
          anhaengeErlaubt={false}
          websucheErlaubt={false}
          onStopp={() => laufend?.abbrechen()}
        />
      </div>
    );
  }

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-6 px-8 py-10">
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Dokument analysieren</h1>
        <p className="text-sm text-muted-foreground">
          PDF, DOCX, TXT oder Markdown – der Inhalt bleibt lokal und wird nur für die Analyse an den
          gewählten KI-Anbieter geschickt.
        </p>
      </header>
      <Card className="w-full max-w-2xl">
        <CardContent className="flex flex-col gap-4">
          <button
            type="button"
            onDrop={onDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => dateiWahl.current?.click()}
            className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-muted-foreground hover:bg-accent/40"
          >
            {datei ? (
              <>
                <FileTextIcon className="size-8" />
                <span className="text-sm font-medium text-foreground">{datei.name}</span>
                <span className="text-xs">
                  {(datei.bytes.byteLength / 1024).toLocaleString("de-DE", {
                    maximumFractionDigits: 0,
                  })}{" "}
                  KB – klicken zum Wechseln
                </span>
              </>
            ) : (
              <>
                <UploadIcon className="size-8" />
                <span className="text-sm">Datei hierher ziehen oder klicken</span>
              </>
            )}
          </button>
          <input
            ref={dateiWahl}
            type="file"
            accept=".pdf,.docx,.txt,.md,.markdown"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void dateiAufnehmen(f);
              e.target.value = "";
            }}
          />
          <div className="flex gap-2">
            <Select value={aktion} onValueChange={(a) => setAktion(a as DokumentAktion)}>
              <SelectTrigger className="w-56" aria-label="Aktion">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOKUMENT_AKTIONEN.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.titel}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {aktionInfo.brauchtExtra !== "nein" && (
              <Input
                className="select-text"
                aria-label={aktionInfo.brauchtExtra === "sprache" ? "Zielsprache" : "Frage"}
                placeholder={
                  aktionInfo.brauchtExtra === "sprache"
                    ? "Zielsprache (Standard: Englisch)"
                    : "Deine Frage…"
                }
                value={extra}
                onChange={(e) => setExtra(e.target.value)}
              />
            )}
            <Button
              className="ml-auto"
              disabled={
                !datei || beschaeftigt || (aktionInfo.brauchtExtra === "frage" && !extra.trim())
              }
              onClick={() => void analysieren()}
            >
              {beschaeftigt ? <Loader2Icon className="animate-spin" /> : null}
              Analysieren
            </Button>
          </div>
          {fehlerText && (
            <p role="alert" className="text-sm text-destructive">
              {fehlerText}
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
