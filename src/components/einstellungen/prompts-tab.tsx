// Einstellungen → Prompts (1.8): Vorlagen mit {Platzhaltern} pflegen.
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePromptMutationen, usePrompts } from "@/app/prompts";
import { platzhalterIn } from "@/core/prompts/vorlagen";

export function PromptsTab() {
  const prompts = usePrompts();
  const { anlegen, loeschen } = usePromptMutationen();
  const [neu, setNeu] = useState({ name: "", inhalt: "", kategorie: "" });

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="grid gap-3 rounded-lg border p-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="prompt-name">Name</Label>
            <Input
              id="prompt-name"
              className="select-text"
              value={neu.name}
              onChange={(e) => setNeu({ ...neu, name: e.target.value })}
              placeholder="z. B. Übersetzen"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="prompt-kategorie">Kategorie</Label>
            <Input
              id="prompt-kategorie"
              className="select-text"
              value={neu.kategorie}
              onChange={(e) => setNeu({ ...neu, kategorie: e.target.value })}
              placeholder="Allgemein"
            />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="prompt-text">Vorlagentext</Label>
          <Textarea
            id="prompt-text"
            rows={3}
            className="select-text"
            value={neu.inhalt}
            onChange={(e) => setNeu({ ...neu, inhalt: e.target.value })}
            placeholder="Übersetze {Text} nach {Sprache}."
          />
          <p className="text-xs text-muted-foreground">
            Platzhalter in geschweiften Klammern, z. B. {"{Text}"} – sie bleiben beim Einfügen
            stehen und werden vor dem Senden ausgefüllt.
          </p>
        </div>
        <Button
          className="justify-self-start"
          disabled={!neu.name.trim() || !neu.inhalt.trim()}
          onClick={() => {
            anlegen.mutate({ name: neu.name, inhalt: neu.inhalt, kategorie: neu.kategorie });
            setNeu({ name: "", inhalt: "", kategorie: "" });
          }}
        >
          <PlusIcon /> Vorlage anlegen
        </Button>
      </div>
      <div className="flex flex-col divide-y rounded-lg border">
        {(prompts.data ?? []).length === 0 && (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            Noch keine Vorlagen – im Chat per „/" abrufbar, sobald welche existieren.
          </p>
        )}
        {(prompts.data ?? []).map((p) => (
          <div key={p.id} className="flex items-start gap-3 px-3 py-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-medium">
                {p.name}
                <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {p.kategorie}
                </span>
              </span>
              <span className="truncate text-xs text-muted-foreground">{p.inhalt}</span>
              {platzhalterIn(p.inhalt).length > 0 && (
                <span className="text-[10px] text-muted-foreground">
                  Platzhalter: {platzhalterIn(p.inhalt).join(" ")}
                </span>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`${p.name} löschen`}
              onClick={() => loeschen.mutate(p.id)}
            >
              <Trash2Icon />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
