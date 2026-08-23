// URL-Analyse (2.3): SSRF-geschützter Abruf (Rust) → Titel/Host-Karte → Analyse-Chat (Kanal „url").
import { invoke } from "@tauri-apps/api/core";
import { useQueryClient } from "@tanstack/react-query";
import { GlobeIcon, Loader2Icon } from "lucide-react";
import { useState } from "react";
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
import { URL_AKTIONEN, urlAnfrageText, type UrlAktion } from "@/core/url/aktionen";
import { MIN_URL_TEXT, htmlZuText } from "@/core/url/html-text";

interface UrlInhalt {
  html: string;
  end_url: string;
  status: number;
}

export function UrlScreen() {
  const queryClient = useQueryClient();
  const { sessionId, setSessionId } = useSessionRoute();
  const [url, setUrl] = useState("");
  const [aktion, setAktion] = useState<UrlAktion>("zusammenfassen");
  const [extra, setExtra] = useState("");
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [fehlerText, setFehlerText] = useState<string | null>(null);
  const [vorschau, setVorschau] = useState<{ titel: string; host: string; zeichen: number } | null>(
    null,
  );

  const nachrichten = useNachrichten(sessionId);
  const laufend = useChatStore((s) => s.laufend);
  const chatFehler = useChatStore((s) => s.fehler);
  const streamingHier = laufend && laufend.sessionId === sessionId;
  const aktionInfo = URL_AKTIONEN.find((a) => a.id === aktion)!;

  // Start-Karte: Adresse übernehmen und direkt zusammenfassen
  useEntwurfEinmal(sessionId, (text) => {
    setUrl(text);
    void analysieren(text);
  });

  async function analysieren(eingabeUrl: string = url) {
    const ziel = eingabeUrl.trim();
    if (!ziel) return;
    setBeschaeftigt(true);
    setFehlerText(null);
    setVorschau(null);
    try {
      const eingabe = /^https?:\/\//i.test(ziel) ? ziel : `https://${ziel}`;
      const inhalt = await invoke<UrlInhalt>("url_laden", { url: eingabe });
      const { titel, text } = htmlZuText(inhalt.html);
      const host = new URL(inhalt.end_url).host;
      setVorschau({ titel: titel || host, host, zeichen: text.length });
      if (text.length < MIN_URL_TEXT) {
        setFehlerText(
          "Konnte aus der Webseite kaum Text extrahieren — vielleicht eine Login-Seite oder geschützte Ressource?",
        );
        return;
      }
      const anfrage = urlAnfrageText(aktion, extra, inhalt.end_url, text);
      const ergebnis = await sendeNachricht(
        queryClient,
        "url",
        null,
        anfrage,
        [],
        false,
        `${titel || host} – ${aktionInfo.titel}`,
        setSessionId, // sofort umschalten: der Stream ist ab der ersten Antwort sichtbar
      );
      setSessionId(ergebnis.sessionId);
    } catch (fehler) {
      setFehlerText(fehler instanceof Error ? fehler.message : String(fehler));
    } finally {
      setBeschaeftigt(false);
    }
  }

  if (sessionId !== null) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {vorschau && (
          <div className="flex items-center gap-2 border-b px-6 py-2 text-sm">
            <GlobeIcon className="size-4 text-muted-foreground" />
            <span className="truncate font-medium">{vorschau.titel}</span>
            <span className="text-xs text-muted-foreground">{vorschau.host}</span>
          </div>
        )}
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
          onSenden={(text) => sendeNachricht(queryClient, "url", sessionId, text)}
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
        <h1 className="text-2xl font-semibold tracking-tight">URL-Analyse</h1>
        <p className="text-sm text-muted-foreground">
          Webseite zusammenfassen, übersetzen oder gezielt befragen. Private und lokale Adressen
          sind aus Sicherheitsgründen gesperrt.
        </p>
      </header>
      <Card className="w-full max-w-2xl">
        <CardContent className="flex flex-col gap-3">
          <Input
            className="select-text font-mono text-sm"
            aria-label="URL"
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void analysieren();
            }}
            autoFocus
          />
          <div className="flex gap-2">
            <Select value={aktion} onValueChange={(a) => setAktion(a as UrlAktion)}>
              <SelectTrigger className="w-52" aria-label="Aktion">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {URL_AKTIONEN.map((a) => (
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
                !url.trim() ||
                beschaeftigt ||
                (aktionInfo.brauchtExtra === "frage" && !extra.trim())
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
