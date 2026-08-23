// Wissensbasis (4.1–4.3): Frage-Chat mit Quellen + Dokumentverwaltung mit Index-Jobs.
import { useQueryClient } from "@tanstack/react-query";
import {
  FileTextIcon,
  Loader2Icon,
  RefreshCwIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { Composer } from "@/components/chat/composer";
import { NachrichtenListe } from "@/components/chat/nachrichten-liste";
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useChatStore } from "@/app/chat-store";
import { useShellStore } from "@/app/shell-store";
import { useJobAbbrechen, useJobs } from "@/app/jobs";
import { useNachrichten } from "@/app/verlaeufe";
import {
  dokumentHinzufuegen,
  dokumentLoeschen,
  indexieren,
  useDokumente,
  useEmbeddingModell,
  wissensbasisFrage,
  dokumenteRepository,
  DOKUMENTE_KEY,
} from "@/app/wissensbasis";
import type { DocumentRow, JobRow } from "@/db/schema";

function StatusBadge({
  dokument,
  aktivesModell,
}: {
  dokument: DocumentRow;
  aktivesModell: string | null;
}) {
  if (dokument.status === "indexierung") return <Badge variant="secondary">indexiert…</Badge>;
  if (dokument.status === "fehler") return <Badge variant="destructive">Fehler</Badge>;
  if (dokument.status === "indiziert") {
    // Modellwechsel: fremde Vektoren sind unbrauchbar – die Suche lässt sie aus
    if (aktivesModell && dokument.embeddingModell && dokument.embeddingModell !== aktivesModell) {
      return (
        <Badge
          variant="destructive"
          title="Mit anderem Embedding-Modell indiziert – neu indexieren"
        >
          Reindex nötig
        </Badge>
      );
    }
    return <Badge>indiziert</Badge>;
  }
  return <Badge variant="secondary">neu</Badge>;
}

function JobZeile({ job, onAbbrechen }: { job: JobRow; onAbbrechen: (id: number) => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2">
      <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs">{job.meldung ?? "Indexierung läuft…"}</p>
        <div
          role="progressbar"
          aria-valuenow={job.fortschritt}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Fortschritt der Indexierung"
          className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary" style={{ width: `${job.fortschritt}%` }} />
        </div>
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">{job.fortschritt} %</span>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label="Job abbrechen"
        onClick={() => onAbbrechen(job.id)}
      >
        <XIcon />
      </Button>
    </div>
  );
}

export function WissensbasisScreen() {
  const queryClient = useQueryClient();
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [uploadFehler, setUploadFehler] = useState<string | null>(null);
  const [loeschenVon, setLoeschenVon] = useState<DocumentRow | null>(null);
  const dateiWahl = useRef<HTMLInputElement>(null);

  const dokumente = useDokumente();
  const embeddingModell = useEmbeddingModell();
  const jobs = useJobs();
  const jobAbbrechen = useJobAbbrechen();
  const nachrichten = useNachrichten(sessionId);
  const laufend = useChatStore((s) => s.laufend);
  const chatFehler = useChatStore((s) => s.fehler);
  const setFehler = useChatStore((s) => s.setFehler);
  const streamingHier = laufend !== null && laufend.sessionId === sessionId;

  const entwurf = useShellStore((s) => s.entwurf);
  const setEntwurf = useShellStore((s) => s.setEntwurf);
  const entwurfGesendet = useRef(false);

  // Sidebar-Klick auf einen Wissensbasis-Verlauf: reaktiv übernehmen, auch wenn der
  // Screen bereits offen ist; danach den Merker leeren.
  const gemerkteSession = useShellStore((s) => s.wissensbasisSession);
  if (gemerkteSession !== null && gemerkteSession !== sessionId) {
    // Render-Anpassung statt Effekt: übernimmt die Session auch bei offenem Screen
    setSessionId(gemerkteSession);
  }
  useEffect(() => {
    if (gemerkteSession !== null) useShellStore.getState().setWissensbasisSession(null);
  }, [gemerkteSession]);

  const laufendeJobs = (jobs.data ?? []).filter((j) => j.status === "laeuft");
  const indizierte = (dokumente.data ?? []).filter(
    (d) => d.aktiv && d.status === "indiziert",
  ).length;

  async function fragen(text: string) {
    setFehler(null);
    try {
      await wissensbasisFrage(queryClient, sessionId, text, setSessionId);
    } catch (fehler) {
      setFehler(fehler instanceof Error ? fehler.message : "Unbekannter Fehler.");
      throw fehler; // Composer behält die Eingabe
    }
  }

  // Entwurf von der Start-Karte automatisch als erste Frage senden
  useEffect(() => {
    if (sessionId === null && entwurf.trim() && !entwurfGesendet.current && !laufend) {
      entwurfGesendet.current = true;
      const text = entwurf;
      setEntwurf("");
      fragen(text).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bewusst nur beim ersten Rendern
  }, []);

  async function dateienHochladen(dateien: FileList | File[]) {
    setUploadFehler(null);
    for (const f of Array.from(dateien)) {
      try {
        await dokumentHinzufuegen(queryClient, {
          name: f.name,
          bytes: new Uint8Array(await f.arrayBuffer()),
        });
      } catch (fehler) {
        setUploadFehler(
          fehler instanceof Error
            ? `${f.name}: ${fehler.message}`
            : `${f.name}: Upload fehlgeschlagen.`,
        );
      }
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    void dateienHochladen(event.dataTransfer.files);
  }

  return (
    <Tabs defaultValue="fragen" className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b px-6 py-2">
        <TabsList>
          <TabsTrigger value="fragen">Fragen</TabsTrigger>
          <TabsTrigger value="dokumente">
            Dokumente
            {dokumente.data && dokumente.data.length > 0 && (
              <span className="ml-1 text-xs text-muted-foreground">({dokumente.data.length})</span>
            )}
          </TabsTrigger>
        </TabsList>
        {laufendeJobs.length > 0 && (
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {laufendeJobs.length === 1
              ? "1 Index-Job läuft"
              : `${laufendeJobs.length} Index-Jobs laufen`}
          </span>
        )}
      </div>

      <TabsContent
        value="fragen"
        forceMount
        className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          {(nachrichten.data?.length ?? 0) === 0 && !streamingHier ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
              <p className="text-lg font-medium">Frage an deine Wissensbasis</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {indizierte > 0
                  ? `Bütti durchsucht ${indizierte} ${indizierte === 1 ? "Dokument" : "Dokumente"} und nennt die Quellen zur Antwort.`
                  : "Noch keine Dokumente indiziert – lade im Tab Dokumente PDF, DOCX, TXT oder Markdown hoch."}
              </p>
            </div>
          ) : (
            <NachrichtenListe
              nachrichten={nachrichten.data ?? []}
              laufenderText={streamingHier ? (laufend?.text ?? "") : null}
            />
          )}
        </div>
        {chatFehler && (
          <p role="alert" className="border-t bg-destructive/10 px-6 py-2 text-sm text-destructive">
            {chatFehler}
          </p>
        )}
        <Composer
          laeuft={Boolean(streamingHier)}
          onSenden={(text) => fragen(text)}
          onStopp={() => laufend?.abbrechen()}
          anhaengeErlaubt={false}
          websucheErlaubt={false}
        />
      </TabsContent>

      <TabsContent value="dokumente" className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
          <button
            type="button"
            onDrop={onDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => dateiWahl.current?.click()}
            className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-muted-foreground hover:bg-accent/40"
          >
            <UploadIcon className="size-7" />
            <span className="text-sm">
              Dateien hierher ziehen oder klicken – PDF, DOCX, TXT, Markdown
            </span>
            <span className="text-xs">Hochladen startet die Indexierung automatisch.</span>
          </button>
          <input
            ref={dateiWahl}
            type="file"
            accept=".pdf,.docx,.txt,.md,.markdown"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void dateienHochladen(e.target.files);
              e.target.value = "";
            }}
          />
          {uploadFehler && (
            <p role="alert" className="text-sm text-destructive">
              {uploadFehler}
            </p>
          )}

          {laufendeJobs.length > 0 && (
            <div className="flex flex-col gap-2" aria-label="Laufende Index-Jobs">
              {laufendeJobs.map((job) => (
                <JobZeile key={job.id} job={job} onAbbrechen={(id) => jobAbbrechen.mutate(id)} />
              ))}
            </div>
          )}

          {(dokumente.data ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Noch keine Dokumente in der Wissensbasis.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {(dokumente.data ?? []).map((dokument) => (
                <li
                  key={dokument.id}
                  className={`flex items-center gap-3 rounded-lg border bg-card px-4 py-3 ${dokument.aktiv ? "" : "opacity-55"}`}
                >
                  <FileTextIcon className="size-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{dokument.dateiname}</p>
                    <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <StatusBadge
                        dokument={dokument}
                        aktivesModell={embeddingModell.data?.technischerName ?? null}
                      />
                      <span>{dokument.chunkAnzahl} Chunks</span>
                      {dokument.seiten !== null && <span>{dokument.seiten} Seiten</span>}
                      <span>
                        {(dokument.groesseBytes / 1024).toLocaleString("de-DE", {
                          maximumFractionDigits: 0,
                        })}{" "}
                        KB
                      </span>
                      <span>
                        {dokument.hochgeladenAm.toLocaleDateString("de-DE")}{" "}
                        {dokument.hochgeladenAm.toLocaleTimeString("de-DE", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </p>
                    {dokument.status === "fehler" && dokument.statusMeldung && (
                      <p role="alert" className="mt-1 text-xs text-destructive">
                        {dokument.statusMeldung}
                      </p>
                    )}
                  </div>
                  <label className="flex items-center gap-1 text-xs text-muted-foreground">
                    Aktiv
                    <Switch
                      checked={dokument.aktiv}
                      aria-label={`${dokument.dateiname} in der Suche verwenden`}
                      onCheckedChange={(aktiv) => {
                        void dokumenteRepository()
                          .setzeAktiv(dokument.id, aktiv)
                          .then(() => queryClient.invalidateQueries({ queryKey: DOKUMENTE_KEY }));
                      }}
                    />
                  </label>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${dokument.dateiname} neu indexieren`}
                    title="Neu indexieren (ersetzt alle Chunks)"
                    disabled={laufendeJobs.some((j) => j.kontext === String(dokument.id))}
                    onClick={() => void indexieren(queryClient, dokument.id)}
                  >
                    <RefreshCwIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${dokument.dateiname} löschen`}
                    onClick={() => setLoeschenVon(dokument)}
                  >
                    <Trash2Icon />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </TabsContent>

      <AlertDialog open={loeschenVon !== null} onOpenChange={(o) => !o && setLoeschenVon(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Dokument löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{loeschenVon?.dateiname}" wird mit allen Chunks und Embeddings endgültig gelöscht.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (loeschenVon) void dokumentLoeschen(queryClient, loeschenVon.id);
                setLoeschenVon(null);
              }}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Tabs>
  );
}
