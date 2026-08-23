import { MODUL_ICONS } from "@/components/modul-icons";
import { Card, CardContent } from "@/components/ui/card";
import { useShellStore } from "@/app/shell-store";
import { modulNachId, zielNachId, type ModulId } from "@/core/shell/module";

/** Platzhalter für Module, die laut Plan erst in einer späteren Aufgabe Funktion bekommen. */
export function ModulPlatzhalter({ modulId }: { modulId: ModulId }) {
  const modul = modulNachId(modulId);
  const Icon = MODUL_ICONS[modulId];
  const entwurf = useShellStore((s) => s.entwurf);
  const ziel = useShellStore((s) => s.ziel);
  const entwurfGehoertHierher = entwurf.trim() !== "" && zielNachId(ziel).modul === modulId;

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-6 px-8 py-10 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <Icon className="size-7" />
      </div>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{modul.titel}</h1>
        <p className="max-w-md text-muted-foreground">{modul.beschreibung}</p>
        <p className="text-sm text-muted-foreground">
          Funktion folgt mit Aufgabe {modul.phase} des Umsetzungsplans.
        </p>
      </div>
      {entwurfGehoertHierher && (
        <Card className="w-full max-w-xl text-left">
          <CardContent className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Dein Entwurf</span>
            <p className="whitespace-pre-wrap select-text">{entwurf}</p>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
