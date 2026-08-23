import { useNavigate } from "@tanstack/react-router";
import { ArrowUpIcon, ChevronDownIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { ZIEL_ICONS } from "@/components/modul-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useShellStore } from "@/app/shell-store";
import { ZIELE, modulNachId, zielNachId, type ZielId } from "@/core/shell/module";
import { useVorschlaege } from "@/app/vorschlaege";
import { useQuery } from "@tanstack/react-query";
import { appSettings } from "@/app/datenbank";
import {
  DATENSCHUTZ_KEY,
  pruefeSensibleDaten,
  prueferAktiv,
  type Befund,
} from "@/core/datenschutz/pruefer";

/**
 * Eingabekarte des Start-Screens (docs/03 §2, Vorbild Merkulys _AlphaStart):
 * Text, Ziel-Auswahl, Modell-Platzhalter, Vorschlags-Chips und der große Plus-Einstieg.
 */
export function StartCard() {
  const navigate = useNavigate();
  const ziel = useShellStore((s) => s.ziel);
  const entwurf = useShellStore((s) => s.entwurf);
  const setZiel = useShellStore((s) => s.setZiel);
  const setEntwurf = useShellStore((s) => s.setEntwurf);
  const ersteAktion = useShellStore((s) => s.ersteAktion);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const eingabeId = useId();
  const [warnung, setWarnung] = useState<Befund[] | null>(null);
  const pruefer = useQuery({
    queryKey: ["settings", DATENSCHUTZ_KEY],
    queryFn: () =>
      appSettings()
        .get(DATENSCHUTZ_KEY)
        .catch(() => null),
  });

  const aktuellesZiel = zielNachId(ziel);
  const ZielIcon = ZIEL_ICONS[ziel];
  const chips = useVorschlaege(ziel).data ?? [];

  function wirklichStarten(zielId: ZielId, text: string) {
    setWarnung(null);
    ersteAktion(zielId, text.trim());
    void navigate({ to: modulNachId(zielNachId(zielId).modul).pfad });
  }

  function starten(zielId: ZielId, text: string) {
    // Datenschutz-Prüfer (1.9) auch am Start-Einstieg
    if (text.trim() && prueferAktiv(pruefer.data ?? null)) {
      const befunde = pruefeSensibleDaten(text);
      if (befunde.length > 0) {
        setWarnung(befunde);
        return;
      }
    }
    wirklichStarten(zielId, text);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sendet, Shift+Enter macht einen Zeilenumbruch (wie in Merkuly)
    // WebKit feuert das Kompositions-Enter mit keyCode 229 und isComposing === false
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      event.nativeEvent.keyCode !== 229
    ) {
      event.preventDefault();
      if (entwurf.trim() || !aktuellesZiel.eingabeNoetig) starten(ziel, entwurf);
    }
  }

  function chipUebernehmen(text: string) {
    setEntwurf(text);
    textareaRef.current?.focus();
  }

  return (
    <div className="flex w-full max-w-2xl flex-col items-center gap-6">
      {warnung && (
        <div
          role="alertdialog"
          aria-label="Hinweis auf sensible Daten"
          className="flex w-full flex-col gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2"
        >
          <p className="text-sm">
            Die Eingabe enthält möglicherweise sensible Daten:{" "}
            <strong>{warnung.map((b) => b.kategorie).join(", ")}</strong>. Sie würde an den
            KI-Anbieter übertragen.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setWarnung(null)}>
              Bearbeiten
            </Button>
            <Button size="sm" onClick={() => wirklichStarten(ziel, entwurf)}>
              Trotzdem senden
            </Button>
          </div>
        </div>
      )}
      <Card className="w-full gap-0 py-0 shadow-sm">
        <CardContent className="px-4 pt-4 pb-2">
          <label htmlFor={eingabeId} className="sr-only">
            Eingabe für Bütti
          </label>
          <Textarea
            id={eingabeId}
            ref={textareaRef}
            value={entwurf}
            onChange={(event) => setEntwurf(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={aktuellesZiel.platzhalter}
            rows={3}
            autoFocus
            className="min-h-20 resize-none border-0 bg-transparent p-0 shadow-none select-text focus-visible:ring-0 dark:bg-transparent"
          />
        </CardContent>
        <CardFooter className="flex items-center gap-2 px-3 pb-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Ziel wählen">
                <ZielIcon />
                {aktuellesZiel.titel}
                <ChevronDownIcon className="text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-80">
              <DropdownMenuLabel>Wohin soll die Eingabe?</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup
                value={ziel}
                onValueChange={(wert) => setZiel(wert as ZielId)}
              >
                {ZIELE.map((z) => {
                  const Icon = ZIEL_ICONS[z.id];
                  return (
                    <DropdownMenuRadioItem key={z.id} value={z.id} className="items-start">
                      <Icon className="mt-0.5" />
                      <span className="flex flex-col gap-0.5">
                        <span>{z.titel}</span>
                        <span className="text-xs text-muted-foreground">{z.hinweis}</span>
                      </span>
                    </DropdownMenuRadioItem>
                  );
                })}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="inline-flex">
                <Button variant="ghost" size="sm" disabled aria-label="Modell wählen">
                  <SparklesIcon />
                  Modell
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              Modellwahl folgt mit der Modellverwaltung (Aufgabe 1.3).
            </TooltipContent>
          </Tooltip>

          <Button
            size="icon-sm"
            className="ml-auto"
            aria-label="Senden"
            disabled={aktuellesZiel.eingabeNoetig && !entwurf.trim()}
            onClick={() => starten(ziel, entwurf)}
          >
            <ArrowUpIcon />
          </Button>
        </CardFooter>
      </Card>

      {chips.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-2" aria-label="Vorschläge">
          {chips.map((chip) => (
            <li key={chip}>
              <Button variant="secondary" size="sm" onClick={() => chipUebernehmen(chip)}>
                {chip}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="lg" className="rounded-full px-5">
            <PlusIcon />
            Neu …
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-72">
          <DropdownMenuLabel>Neu beginnen mit</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {ZIELE.map((z) => {
            const Icon = ZIEL_ICONS[z.id];
            return (
              <DropdownMenuItem key={z.id} onSelect={() => starten(z.id, entwurf)}>
                <Icon />
                {z.titel}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
