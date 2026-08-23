// Einstellungen → Bütti (1.7): Name, Begrüßung, Systemprompt.
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePersona, usePersonaSpeichern } from "@/app/persona";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { appSettings } from "@/app/datenbank";
import { DATENSCHUTZ_KEY, prueferAktiv } from "@/core/datenschutz/pruefer";
import { PERSONA_STANDARD, type Persona } from "@/core/persona/persona";

export function PersonaTab() {
  const persona = usePersona();
  const speichern = usePersonaSpeichern();
  const queryClient = useQueryClient();
  const pruefer = useQuery({
    queryKey: ["settings", DATENSCHUTZ_KEY],
    queryFn: () =>
      appSettings()
        .get(DATENSCHUTZ_KEY)
        .catch(() => null),
  });
  const prueferSetzen = useMutation({
    mutationFn: (an: boolean) => appSettings().set(DATENSCHUTZ_KEY, an ? "an" : "aus"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["settings", DATENSCHUTZ_KEY] }),
  });
  const [entwurf, setEntwurf] = useState<Persona>({ ...PERSONA_STANDARD });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Formular mit geladenen Werten füllen
    if (persona.data) setEntwurf(persona.data);
  }, [persona.data]);

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="persona-name">Name des Assistenten</Label>
          <Input
            id="persona-name"
            className="select-text"
            value={entwurf.name}
            onChange={(e) => setEntwurf({ ...entwurf, name: e.target.value })}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="persona-gruss">Begrüßung auf dem Start-Screen</Label>
          <Input
            id="persona-gruss"
            className="select-text"
            value={entwurf.begruessung}
            onChange={(e) => setEntwurf({ ...entwurf, begruessung: e.target.value })}
          />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="persona-prompt">Systemprompt (Tonalität und Verhalten)</Label>
        <Textarea
          id="persona-prompt"
          rows={6}
          className="select-text"
          value={entwurf.systemprompt}
          onChange={(e) => setEntwurf({ ...entwurf, systemprompt: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">
          Der Systemprompt wird jeder Chat-Anfrage vorangestellt. Leere Felder fallen auf den
          Bütti-Standard zurück.
        </p>
      </div>
      <label className="flex items-center justify-between rounded-lg border px-3 py-2">
        <span className="flex flex-col">
          <span className="text-sm font-medium">Datenschutz-Prüfer</span>
          <span className="text-xs text-muted-foreground">
            Warnt vor dem Senden bei IBAN, E-Mail, Telefonnummern und ähnlichen Angaben.
          </span>
        </span>
        <Switch
          checked={prueferAktiv(pruefer.data ?? null)}
          onCheckedChange={(an) => prueferSetzen.mutate(an)}
          aria-label="Datenschutz-Prüfer umschalten"
        />
      </label>
      <div className="flex gap-2">
        <Button onClick={() => speichern.mutate(entwurf)} disabled={speichern.isPending}>
          Speichern
        </Button>
        <Button variant="outline" onClick={() => setEntwurf({ ...PERSONA_STANDARD })}>
          Auf Standard zurücksetzen
        </Button>
        {speichern.isSuccess && (
          <span role="status" className="self-center text-sm text-muted-foreground">
            Gespeichert.
          </span>
        )}
      </div>
    </div>
  );
}
