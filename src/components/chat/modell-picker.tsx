// Modell-Picker (1.3): aktive Textmodelle mit Provider-Badge; Auswahl wird als Standard gespeichert.
import { SparklesIcon } from "lucide-react";
import { ProviderBadge } from "@/components/provider-badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAktiveTextmodelle, useStandardModell, useStandardModellSetzen } from "@/app/modelle";

export function ModellPicker() {
  const modelle = useAktiveTextmodelle();
  const standard = useStandardModell();
  const setzen = useStandardModellSetzen();
  const liste = modelle.data ?? [];
  const wert =
    standard.data && liste.some((m) => m.technischerName === standard.data)
      ? standard.data
      : (liste[0]?.technischerName ?? "");

  if (liste.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">
        Keine Modelle – unter Einstellungen → Modelle übernehmen.
      </span>
    );
  }

  return (
    <Select value={wert} onValueChange={(v) => setzen.mutate(v)}>
      <SelectTrigger
        size="sm"
        aria-label="Modell wählen"
        className="h-8 gap-1.5 border-0 shadow-none"
      >
        <SparklesIcon className="size-4 text-muted-foreground" />
        <SelectValue placeholder="Modell" />
      </SelectTrigger>
      <SelectContent>
        {liste.map((m) => (
          <SelectItem key={m.id} value={m.technischerName}>
            <span className="flex items-center gap-2">
              {m.anzeigename}
              <ProviderBadge providerId={m.provider} />
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
