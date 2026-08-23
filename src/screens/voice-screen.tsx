// Voicestudio (6.3/6.4): Stimmen klonen/kopieren/löschen, Standardstimme, Text vertonen,
// Hintergrundmusik je Stimme (Datei, Lautstärke, Startmodus, Vorhören).
import { useQueryClient } from "@tanstack/react-query";
import {
  CopyIcon,
  DownloadIcon,
  Loader2Icon,
  MusicIcon,
  PlayIcon,
  SquareIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  soundtrackEntfernen,
  soundtrackSpeichern,
  stimmeKlonen,
  stimmeKopieren,
  stimmeLoeschen,
  textVertonen,
  useStandardStimme,
  useStandardStimmeSetzen,
  useStimmen,
  voicesRepository,
} from "@/app/voice";
import { anhangLesen } from "@/lib/anhaenge";
import { audioMimeAusName } from "@/core/voice/audio-mime";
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
import { werkzeugErgebnisSpeichern } from "@/lib/werkzeug-export";
import type { VoiceRow } from "@/db/schema";

const KLON_PROVIDER = [
  { id: "elevenlabs", name: "ElevenLabs" },
  { id: "fishaudio", name: "fish.audio" },
];
const PROBETEXT = "Hallo! So klingt diese Stimme in Anderstand. Schön, dass du reinhörst.";
const AUDIO_ENDUNGEN = ".mp3,.wav,.m4a,.ogg,.webm,.flac";

function useProbe() {
  const [spielt, setSpielt] = useState<number | null>(null);
  const [laedt, setLaedt] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef<string | null>(null);
  function stopp() {
    audio.current?.pause();
    if (url.current) URL.revokeObjectURL(url.current);
    audio.current = null;
    url.current = null;
    setSpielt(null);
  }
  async function abspielen(kennung: number, bytes: Uint8Array, mime = "audio/mpeg") {
    stopp();
    url.current = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
    audio.current = new Audio(url.current);
    audio.current.onended = stopp;
    setSpielt(kennung);
    await audio.current.play();
  }
  return { spielt, laedt, setLaedt, stopp, abspielen };
}

export function VoiceScreen() {
  const queryClient = useQueryClient();
  const stimmen = useStimmen();
  const standard = useStandardStimme();
  const standardSetzen = useStandardStimmeSetzen();
  const probe = useProbe();

  const [klonName, setKlonName] = useState("");
  const [klonProvider, setKlonProvider] = useState("elevenlabs");
  const [klonDatei, setKlonDatei] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const klonWahl = useRef<HTMLInputElement>(null);

  const [loeschenVon, setLoeschenVon] = useState<VoiceRow | null>(null);
  const [vertonText, setVertonText] = useState("");
  const [vertonStimme, setVertonStimme] = useState<string>("");

  const [soundtrackStimme, setSoundtrackStimme] = useState<string>("");
  const [soundtrackDatei, setSoundtrackDatei] = useState<{
    name: string;
    bytes: Uint8Array;
  } | null>(null);
  const [lautstaerke, setLautstaerke] = useState(20);
  const [startModus, setStartModus] = useState<"stimme" | "klick">("stimme");
  const soundtrackWahl = useRef<HTMLInputElement>(null);

  async function lauf(arbeit: () => Promise<void>, erfolgMeldung?: string) {
    setBeschaeftigt(true);
    try {
      await arbeit();
      if (erfolgMeldung) toast.success(erfolgMeldung);
    } catch (fehler) {
      toast.error(fehler instanceof Error ? fehler.message : "Aktion fehlgeschlagen.");
    } finally {
      setBeschaeftigt(false);
    }
  }

  async function probehoeren(stimme: VoiceRow) {
    if (probe.spielt === stimme.id) {
      probe.stopp();
      return;
    }
    probe.setLaedt(stimme.id);
    try {
      const bytes = await textVertonen(PROBETEXT, stimme);
      await probe.abspielen(stimme.id, bytes);
    } catch (fehler) {
      toast.error(fehler instanceof Error ? fehler.message : "Probehören fehlgeschlagen.");
    } finally {
      probe.setLaedt(null);
    }
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
        <h1 className="text-xl font-semibold tracking-tight">Voicestudio</h1>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Stimmen</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {(stimmen.data ?? []).map((stimme) => (
              <div key={stimme.id} className="flex items-center gap-2 rounded-lg border px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {stimme.name}
                    {standard.data === stimme.id && <Badge>Standard</Badge>}
                    {stimme.istSystem && <Badge variant="secondary">System</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground">{stimme.provider}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={
                    probe.spielt === stimme.id ? "Probe stoppen" : `${stimme.name} probehören`
                  }
                  onClick={() => void probehoeren(stimme)}
                >
                  {probe.laedt === stimme.id ? (
                    <Loader2Icon className="animate-spin" />
                  ) : probe.spielt === stimme.id ? (
                    <SquareIcon />
                  ) : (
                    <PlayIcon />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${stimme.name} als Standard`}
                  title="Als Standardstimme fürs Vorlesen"
                  disabled={standard.data === stimme.id}
                  onClick={() => standardSetzen.mutate(stimme.id)}
                >
                  <StarIcon />
                </Button>
                {stimme.samplePfad && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${stimme.name} zu anderem Anbieter kopieren`}
                    title="Zum jeweils anderen Anbieter kopieren"
                    disabled={beschaeftigt}
                    onClick={() =>
                      void lauf(
                        () =>
                          stimmeKopieren(
                            queryClient,
                            stimme.id,
                            stimme.provider === "elevenlabs" ? "fishaudio" : "elevenlabs",
                          ),
                        "Stimme kopiert.",
                      )
                    }
                  >
                    <CopyIcon />
                  </Button>
                )}
                {!stimme.istSystem && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${stimme.name} löschen`}
                    disabled={beschaeftigt}
                    onClick={() => setLoeschenVon(stimme)}
                  >
                    <Trash2Icon />
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Stimme klonen</CardTitle>
            <p className="text-xs text-muted-foreground">
              Audio-Sample (mp3/wav/m4a, max. 25 MB) hochladen – die Stimme entsteht beim Anbieter.
            </p>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2">
            <Input
              className="w-48 select-text"
              placeholder="Name der Stimme"
              aria-label="Name der Stimme"
              value={klonName}
              onChange={(e) => setKlonName(e.target.value)}
            />
            <Select value={klonProvider} onValueChange={setKlonProvider}>
              <SelectTrigger className="w-36" aria-label="Anbieter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KLON_PROVIDER.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input
              ref={klonWahl}
              type="file"
              accept={AUDIO_ENDUNGEN}
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  if (f.size > 25 * 1024 * 1024) {
                    toast.error("Das Sample ist zu groß (maximal 25 MB).");
                  } else {
                    setKlonDatei({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
                  }
                }
                e.target.value = "";
              }}
            />
            <Button variant="outline" onClick={() => klonWahl.current?.click()}>
              {klonDatei ? klonDatei.name : "Sample wählen…"}
            </Button>
            <Button
              disabled={!klonName.trim() || !klonDatei || beschaeftigt}
              onClick={() =>
                void lauf(async () => {
                  await stimmeKlonen(queryClient, klonProvider, klonName.trim(), {
                    name: klonDatei!.name,
                    mime: audioMimeAusName(klonDatei!.name),
                    bytes: klonDatei!.bytes,
                  });
                  setKlonName("");
                  setKlonDatei(null);
                }, "Stimme geklont.")
              }
            >
              {beschaeftigt && <Loader2Icon className="animate-spin" />}
              Klonen
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Text vertonen</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Textarea
              className="select-text"
              rows={3}
              placeholder="Text, der vertont werden soll…"
              aria-label="Text vertonen"
              value={vertonText}
              onChange={(e) => setVertonText(e.target.value)}
            />
            <div className="flex gap-2">
              <Select value={vertonStimme} onValueChange={setVertonStimme}>
                <SelectTrigger className="w-56" aria-label="Stimme">
                  <SelectValue placeholder="Stimme wählen" />
                </SelectTrigger>
                <SelectContent>
                  {(stimmen.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                disabled={!vertonText.trim() || !vertonStimme || beschaeftigt}
                onClick={() =>
                  void lauf(async () => {
                    const stimme = (stimmen.data ?? []).find((s) => String(s.id) === vertonStimme);
                    if (!stimme) return;
                    const bytes = await textVertonen(vertonText, stimme);
                    await werkzeugErgebnisSpeichern("anderstand-voice.mp3", "MP3", ["mp3"], bytes);
                  })
                }
              >
                {beschaeftigt && <Loader2Icon className="animate-spin" />}
                <DownloadIcon /> Vertonen & speichern
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MusicIcon className="size-4" /> Hintergrundmusik beim Vorlesen
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Ein Lied je Stimme, läuft leise in Schleife unter der Stimme (mit Ein-/Ausblenden).
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={soundtrackStimme} onValueChange={setSoundtrackStimme}>
                <SelectTrigger className="w-56" aria-label="Stimme für Hintergrundmusik">
                  <SelectValue placeholder="Stimme wählen" />
                </SelectTrigger>
                <SelectContent>
                  {(stimmen.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input
                ref={soundtrackWahl}
                type="file"
                accept=".mp3,.m4a,.ogg,.wav,.webm"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    if (f.size > 25 * 1024 * 1024)
                      toast.error("Die Datei ist zu groß (max. 25 MB).");
                    else
                      setSoundtrackDatei({
                        name: f.name,
                        bytes: new Uint8Array(await f.arrayBuffer()),
                      });
                  }
                  e.target.value = "";
                }}
              />
              <Button variant="outline" onClick={() => soundtrackWahl.current?.click()}>
                {soundtrackDatei ? soundtrackDatei.name : "Lied wählen…"}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs">
                Lautstärke
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={lautstaerke}
                  aria-label="Lautstärke in Prozent"
                  onChange={(e) => setLautstaerke(Number(e.target.value))}
                />
                <span className="w-10 tabular-nums">{lautstaerke} %</span>
              </label>
              <Select
                value={startModus}
                onValueChange={(m) => setStartModus(m as typeof startModus)}
              >
                <SelectTrigger className="w-44" aria-label="Startzeitpunkt">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stimme">Mit der Stimme</SelectItem>
                  <SelectItem value="klick">Sofort beim Klick</SelectItem>
                </SelectContent>
              </Select>
              <Button
                disabled={!soundtrackStimme || beschaeftigt}
                onClick={() =>
                  void lauf(async () => {
                    await soundtrackSpeichern(
                      queryClient,
                      Number(soundtrackStimme),
                      soundtrackDatei,
                      lautstaerke,
                      startModus,
                    );
                    setSoundtrackDatei(null);
                  }, "Hintergrundmusik gespeichert.")
                }
              >
                Speichern
              </Button>
              <Button
                variant="ghost"
                disabled={!soundtrackStimme || beschaeftigt}
                onClick={() =>
                  void lauf(
                    () => soundtrackEntfernen(queryClient, Number(soundtrackStimme)),
                    "Hintergrundmusik entfernt.",
                  )
                }
              >
                Musik entfernen
              </Button>
              <Button
                variant="ghost"
                disabled={!soundtrackStimme || beschaeftigt}
                onClick={() =>
                  void lauf(async () => {
                    const voiceId = Number(soundtrackStimme);
                    const lied = await voicesRepository().soundtrackFuer(voiceId);
                    if (!lied) throw new Error("Für diese Stimme ist kein Lied hinterlegt.");
                    const bytes = await anhangLesen(lied.pfad);
                    await probe.abspielen(-voiceId, bytes, audioMimeAusName(lied.pfad));
                  })
                }
              >
                Vorhören
              </Button>
              {probe.spielt !== null && probe.spielt < 0 && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Vorhören stoppen"
                  onClick={probe.stopp}
                >
                  <SquareIcon />
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={loeschenVon !== null} onOpenChange={(o) => !o && setLoeschenVon(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Stimme löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{loeschenVon?.name}“ wird beim Anbieter und lokal endgültig gelöscht – samt Sample
              und Hintergrundmusik. Das lässt sich nicht rückgängig machen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const stimme = loeschenVon;
                setLoeschenVon(null);
                if (stimme) {
                  void lauf(() => stimmeLoeschen(queryClient, stimme.id), "Stimme gelöscht.");
                }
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
