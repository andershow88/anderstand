import { useNavigate } from "@tanstack/react-router";
import { ArrowUpIcon, ChevronDownIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useId, useRef, type KeyboardEvent } from "react";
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
import { vorschlaegeFuer } from "@/core/shell/vorschlaege";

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

  const aktuellesZiel = zielNachId(ziel);
  const ZielIcon = ZIEL_ICONS[ziel];
  const chips = vorschlaegeFuer(ziel);

  function starten(zielId: ZielId, text: string) {
    ersteAktion(zielId, text.trim());
    void navigate({ to: modulNachId(zielNachId(zielId).modul).pfad });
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
