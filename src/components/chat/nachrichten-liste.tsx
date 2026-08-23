import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { KostenPille } from "./kosten-pille";
import { Markdown } from "./markdown";
import { VorleseKnopf } from "./vorlese-knopf";
import { oeffneImBrowser } from "@/lib/browser";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { sessionsRepository } from "@/app/verlaeufe";
import { anhangLesen } from "@/lib/anhaenge";
import { bytesZuBase64 } from "@/core/anhaenge/bilder";
import type { Quelle } from "@/core/provider/chat";
import type { AttachmentRow, MessageRow } from "@/db/schema";
import { cn } from "@/lib/utils";

function KopierKnopf({ text }: { text: string }) {
  const [kopiert, setKopiert] = useState(false);
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label="Antwort kopieren"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setKopiert(true);
          window.setTimeout(() => setKopiert(false), 1500);
        });
      }}
    >
      {kopiert ? <CheckIcon /> : <CopyIcon />}
    </Button>
  );
}

function AnhangBild({ anhang }: { anhang: AttachmentRow }) {
  const bild = useQuery({
    queryKey: ["anhang", anhang.id],
    queryFn: async () => bytesZuBase64(await anhangLesen(anhang.pfad)),
    staleTime: Infinity,
  });
  if (!bild.data) return null;
  return (
    <img
      src={`data:${anhang.mime};base64,${bild.data}`}
      alt={anhang.dateiname}
      className="max-h-40 rounded-lg border object-cover"
    />
  );
}

function LangerText({ inhalt }: { inhalt: string }) {
  const [offen, setOffen] = useState(false);
  if (inhalt.length <= 800) return <>{inhalt}</>;
  return (
    <>
      {offen ? inhalt : `${inhalt.slice(0, 400).trimEnd()}…`}
      <button
        type="button"
        className="mt-1 block text-xs underline underline-offset-2 opacity-80"
        onClick={() => setOffen((o) => !o)}
      >
        {offen
          ? "Weniger anzeigen"
          : `Ganzen Inhalt anzeigen (${inhalt.length.toLocaleString("de-DE")} Zeichen)`}
      </button>
    </>
  );
}

function Blase({ nachricht, anhaenge }: { nachricht: MessageRow; anhaenge: AttachmentRow[] }) {
  if (nachricht.rolle === "user") {
    return (
      <div className="flex flex-col items-end gap-1.5">
        {anhaenge.length > 0 && (
          <div className="flex max-w-[75%] flex-wrap justify-end gap-1.5">
            {anhaenge.map((a) => (
              <AnhangBild key={a.id} anhang={a} />
            ))}
          </div>
        )}
        <div className="max-w-[75%] rounded-2xl rounded-br-sm bg-primary px-4 py-2 text-sm whitespace-pre-wrap text-primary-foreground select-text">
          <LangerText inhalt={nachricht.inhalt} />
        </div>
      </div>
    );
  }
  const quellen: Quelle[] = (() => {
    try {
      return nachricht.quellen ? (JSON.parse(nachricht.quellen) as Quelle[]) : [];
    } catch {
      return [];
    }
  })();
  return (
    <div className="group flex flex-col items-start gap-1">
      <div className="max-w-[85%] rounded-2xl rounded-bl-sm border bg-card px-4 py-3">
        <Markdown inhalt={nachricht.inhalt} />
      </div>
      {quellen.length > 0 && (
        <ul className="flex max-w-[85%] flex-wrap gap-1.5 pl-1" aria-label="Quellen">
          {quellen.map((q, i) => (
            <li key={q.url || `${q.titel}-${i}`}>
              {q.url ? (
                <a
                  href={q.url}
                  onClick={(event) => {
                    event.preventDefault();
                    void oeffneImBrowser(q.url);
                  }}
                  className="inline-flex max-w-64 items-center gap-1 truncate rounded-full border bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
                  title={q.url}
                >
                  {q.titel}
                </a>
              ) : (
                // Wissensbasis-Quelle: lokales Dokument, nichts zu verlinken
                <span className="inline-flex max-w-64 items-center gap-1 truncate rounded-full border bg-muted/50 px-2.5 py-1 text-xs text-muted-foreground">
                  {q.titel}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-1 pl-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(pointer:coarse)]:opacity-100">
        <KopierKnopf text={nachricht.inhalt} />
        <VorleseKnopf kennung={`nachricht-${nachricht.id}`} text={nachricht.inhalt} />
        <KostenPille
          provider={nachricht.provider}
          modell={nachricht.modell}
          tokensEingabe={nachricht.tokensEingabe}
          tokensAusgabe={nachricht.tokensAusgabe}
          tokensCache={nachricht.tokensCache}
        />
      </div>
    </div>
  );
}

/** Nachrichtenliste mit Auto-Scroll und Streaming-Blase samt Cursor. */
export function NachrichtenListe({
  nachrichten,
  laufenderText,
}: {
  nachrichten: MessageRow[];
  laufenderText: string | null;
}) {
  const ende = useRef<HTMLDivElement>(null);
  const anhaenge = useQuery({
    queryKey: ["anhaenge", nachrichten.map((n) => n.id).join(",")],
    queryFn: () => sessionsRepository().anhaengeFuerNachrichten(nachrichten.map((n) => n.id)),
    enabled: nachrichten.length > 0,
  });
  const anhaengeJeNachricht = new Map<number, AttachmentRow[]>();
  for (const a of anhaenge.data ?? []) {
    anhaengeJeNachricht.set(a.messageId, [...(anhaengeJeNachricht.get(a.messageId) ?? []), a]);
  }
  useEffect(() => {
    // Nur nachziehen, wenn der Nutzer ohnehin am Ende liest – Scrollen nach oben
    // zum Nachlesen darf das Streaming nicht ständig zurückreißen.
    let container: HTMLElement | null = null;
    for (let e = ende.current?.parentElement ?? null; e; e = e.parentElement) {
      if (e.scrollHeight > e.clientHeight + 1) {
        container = e;
        break;
      }
    }
    if (container && container.scrollHeight - container.scrollTop - container.clientHeight > 120) {
      return;
    }
    ende.current?.scrollIntoView({ block: "end" });
  }, [nachrichten.length, laufenderText]);

  return (
    <div className="flex flex-col gap-4 px-6 py-4">
      {nachrichten
        .filter((n) => n.rolle !== "system")
        .map((n) => (
          <Blase key={n.id} nachricht={n} anhaenge={anhaengeJeNachricht.get(n.id) ?? []} />
        ))}
      {laufenderText !== null && (
        <div className="flex flex-col items-start gap-1">
          <div className="max-w-[85%] rounded-2xl rounded-bl-sm border bg-card px-4 py-3">
            {laufenderText === "" ? (
              <span className="text-sm text-muted-foreground">Bütti denkt nach…</span>
            ) : (
              <Markdown inhalt={laufenderText} />
            )}
            <span
              aria-hidden
              className={cn(
                "ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-foreground align-text-bottom",
              )}
            />
          </div>
        </div>
      )}
      <div ref={ende} />
    </div>
  );
}
