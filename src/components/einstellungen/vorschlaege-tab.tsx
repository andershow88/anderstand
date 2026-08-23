// Einstellungen → Vorschläge (1.7): Chips je Bereich pflegen.
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAlleVorschlaege, useVorschlagMutationen } from "@/app/vorschlaege";
import { ZIELE } from "@/core/shell/module";

export function VorschlaegeTab() {
  const alle = useAlleVorschlaege();
  const { anlegen, setzeAktiv, loeschen } = useVorschlagMutationen();
  const [bereich, setBereich] = useState("chat");
  const [text, setText] = useState("");

  const gruppen = new Map<string, NonNullable<typeof alle.data>>();
  for (const s of alle.data ?? []) {
    gruppen.set(s.bereich, [...(gruppen.get(s.bereich) ?? []), s]);
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex gap-2">
        <Select value={bereich} onValueChange={setBereich}>
          <SelectTrigger className="w-40" aria-label="Bereich">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ZIELE.map((z) => (
              <SelectItem key={z.id} value={z.id}>
                {z.titel}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          className="select-text"
          placeholder="Neuer Vorschlags-Chip…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && text.trim()) {
              anlegen.mutate({ bereich, text: text.trim() });
              setText("");
            }
          }}
        />
        <Button
          disabled={!text.trim()}
          onClick={() => {
            anlegen.mutate({ bereich, text: text.trim() });
            setText("");
          }}
        >
          <PlusIcon /> Hinzufügen
        </Button>
      </div>
      {[...gruppen.entries()].map(([gruppenBereich, eintraege]) => (
        <div key={gruppenBereich} className="flex flex-col gap-1">
          <h3 className="text-sm font-medium capitalize">{gruppenBereich}</h3>
          <div className="flex flex-col divide-y rounded-lg border">
            {eintraege.map((s) => (
              <div key={s.id} className="flex items-center gap-2 px-3 py-1.5">
                <span className="flex-1 truncate text-sm">{s.text}</span>
                <Switch
                  checked={s.aktiv}
                  onCheckedChange={(aktiv) => setzeAktiv.mutate({ id: s.id, aktiv })}
                  aria-label={`${s.text} aktiv`}
                />
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`${s.text} löschen`}
                  onClick={() => loeschen.mutate(s.id)}
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
