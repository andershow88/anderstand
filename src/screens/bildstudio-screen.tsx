// Bildstudio (3.1/3.2): Prompt → Bild je Anbieter, Bearbeiten mit Quellbildern, Galerie.
import { useQuery } from "@tanstack/react-query";
import { DownloadIcon, ImageIcon, Loader2Icon, Trash2Icon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { ProviderBadge } from "@/components/provider-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useBildAusfuehren, useBildLoeschen, useGalerie } from "@/app/bildstudio";
import { useModelle } from "@/app/modelle";
import { useEntwurfEinmal } from "@/app/session-route";
import { bildVorbereiten } from "@/lib/anhaenge";
import { anhangLesen } from "@/lib/anhaenge";
import { bytesZuBase64 } from "@/core/anhaenge/bilder";
import type { BildGroesse, BildQualitaet } from "@/core/bilder/typen";
import type { ChatBild } from "@/core/provider/chat";
import type { ProviderId } from "@/core/provider/provider";
import type { BildRow } from "@/db/schema";
import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";

const GROESSEN: BildGroesse[] = ["auto", "1024x1024", "1024x1536", "1536x1024"];
const QUALITAETEN: BildQualitaet[] = ["auto", "low", "medium", "high"];

function GalerieKachel({ bild }: { bild: BildRow }) {
  const loeschen = useBildLoeschen();
  const [loeschenOffen, setLoeschenOffen] = useState(false);
  const daten = useQuery({
    queryKey: ["galerie-bild", bild.id],
    queryFn: async () => bytesZuBase64(await anhangLesen(bild.pfad)),
    staleTime: Infinity,
  });

  async function herunterladen() {
    const ziel = await save({
      defaultPath: `anderstand-bild-${bild.id}.png`,
      filters: [{ name: "PNG", extensions: ["png"] }],
    });
    if (!ziel || !daten.data) return;
    // Binärdaten: über anhang_lesen geladen; export_schreiben erwartet Text → eigener Weg
    await invoke("bild_exportieren", { pfad: ziel, datenBase64: daten.data });
  }

  return (
    <figure className="group relative overflow-hidden rounded-lg border">
      {daten.data ? (
        <img
          src={`data:image/png;base64,${daten.data}`}
          alt={bild.prompt}
          className="aspect-square w-full object-cover"
        />
      ) : (
        <div className="flex aspect-square items-center justify-center text-muted-foreground">
          <ImageIcon />
        </div>
      )}
      <figcaption className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-background/85 px-2 py-1 opacity-0 backdrop-blur transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(pointer:coarse)]:opacity-100">
        <span className="min-w-0 flex-1 truncate text-xs" title={bild.prompt}>
          {bild.prompt}
        </span>
        <ProviderBadge providerId={bild.provider} nurPunkt />
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Bild speichern"
          onClick={() => void herunterladen()}
        >
          <DownloadIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label="Bild aus Galerie löschen"
          onClick={() => setLoeschenOffen(true)}
        >
          <Trash2Icon />
        </Button>
      </figcaption>
      <AlertDialog open={loeschenOffen} onOpenChange={setLoeschenOffen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bild löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Das Bild wird aus der Galerie und von der Platte entfernt.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction onClick={() => loeschen.mutate(bild.id)}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </figure>
  );
}

export function BildstudioScreen() {
  const modelle = useModelle();
  const galerie = useGalerie();
  const ausfuehren = useBildAusfuehren();
  const [prompt, setPrompt] = useState("");
  const [modellId, setModellId] = useState<number | null>(null);
  const [groesse, setGroesse] = useState<BildGroesse>("auto");
  const [qualitaet, setQualitaet] = useState<BildQualitaet>("auto");
  const [quellen, setQuellen] = useState<ChatBild[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const dateiWahl = useRef<HTMLInputElement>(null);

  const bildModelle = (modelle.data ?? []).filter((m) => m.typ === "bild" && m.aktiv);
  const modell = bildModelle.find((m) => m.id === modellId) ?? bildModelle[0];

  // Start-Karte: Beschreibung vorbefüllen – Erzeugen kostet Geld und bleibt ein Klick
  useEntwurfEinmal(null, setPrompt);

  async function los() {
    if (!modell || !prompt.trim()) return;
    setFehler(null);
    try {
      await ausfuehren.mutateAsync({
        providerId: modell.provider as ProviderId,
        modell: modell.technischerName,
        prompt: prompt.trim(),
        groesse,
        qualitaet,
        bilder: quellen,
        art: quellen.length > 0 ? "bearbeitet" : "generiert",
      });
      setQuellen([]);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <section className="flex flex-1 flex-col gap-6 overflow-y-auto px-8 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Bildstudio</h1>
        <p className="text-sm text-muted-foreground">
          Beschreibung in ein Bild verwandeln – mit Quellbildern wird daraus eine Bearbeitung.
        </p>
      </header>
      <Card className="max-w-3xl">
        <CardContent className="flex flex-col gap-3">
          <Textarea
            rows={2}
            className="select-text"
            aria-label="Bildbeschreibung"
            placeholder="Beschreibe das Bild, das entstehen soll…"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={modell ? String(modell.id) : ""}
              onValueChange={(v) => setModellId(Number(v))}
            >
              <SelectTrigger className="w-56" aria-label="Bildmodell">
                <SelectValue placeholder="Bildmodell wählen" />
              </SelectTrigger>
              <SelectContent>
                {bildModelle.map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>
                    <span className="flex items-center gap-2">
                      {m.anzeigename}
                      <ProviderBadge providerId={m.provider} />
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={groesse} onValueChange={(v) => setGroesse(v as BildGroesse)}>
              <SelectTrigger className="w-36" aria-label="Größe">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GROESSEN.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g === "auto" ? "Größe: auto" : g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={qualitaet} onValueChange={(v) => setQualitaet(v as BildQualitaet)}>
              <SelectTrigger className="w-40" aria-label="Qualität">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QUALITAETEN.map((q) => (
                  <SelectItem key={q} value={q}>
                    {q === "auto" ? "Qualität: auto" : q}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input
              ref={dateiWahl}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="hidden"
              onChange={async (e) => {
                setFehler(null);
                try {
                  const neue = await Promise.all(
                    Array.from(e.target.files ?? []).map(async (f) => {
                      const vorbereitet = await bildVorbereiten(
                        f.name,
                        new Uint8Array(await f.arrayBuffer()),
                      );
                      return { mime: vorbereitet.mime, base64: vorbereitet.base64 };
                    }),
                  );
                  setQuellen((alt) => [...alt, ...neue].slice(0, 3));
                } catch (fehler) {
                  setFehler(fehler instanceof Error ? fehler.message : "Bild nicht lesbar.");
                }
                e.target.value = "";
              }}
            />
            <Button variant="outline" size="sm" onClick={() => dateiWahl.current?.click()}>
              <UploadIcon /> Quellbilder ({quellen.length})
            </Button>
            {quellen.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setQuellen([])}>
                Quellen leeren
              </Button>
            )}
            <Button
              className="ml-auto"
              disabled={!modell || !prompt.trim() || ausfuehren.isPending}
              onClick={() => void los()}
            >
              {ausfuehren.isPending ? <Loader2Icon className="animate-spin" /> : null}
              {quellen.length > 0 ? "Bearbeiten" : "Erzeugen"}
            </Button>
          </div>
          {modell?.provider === "xai" && quellen.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Grok unterstützt keine Masken (max. 3 Quellbilder).
            </p>
          )}
          {bildModelle.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Kein Bildmodell aktiv – unter Einstellungen → Modelle Vorschläge übernehmen.
            </p>
          )}
          {fehler && (
            <p role="alert" className="text-sm text-destructive">
              {fehler}
            </p>
          )}
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {(galerie.data ?? []).map((bild) => (
          <GalerieKachel key={bild.id} bild={bild} />
        ))}
        {(galerie.data ?? []).length === 0 && (
          <p className="col-span-full text-sm text-muted-foreground">
            Noch keine Bilder – das erste erzeugte Bild erscheint hier als Kachel.
          </p>
        )}
      </div>
    </section>
  );
}
