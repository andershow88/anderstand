// Einstellungen → Modelle (1.3): pflegbare Liste + Vorschläge je Anbieter + Neu-Dialog.
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ProviderBadge } from "@/components/provider-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useModelle, useModellMutationen } from "@/app/modelle";
import { MODELL_VORSCHLAEGE } from "@/core/modelle/vorschlaege";
import { modelleRepository } from "@/app/modelle";
import { useQueryClient } from "@tanstack/react-query";
import { MODELLE_KEY } from "@/app/modelle";
import { PROVIDER, type ProviderId } from "@/core/provider/provider";

const TYPEN = ["text", "bild", "embedding"] as const;

export function ModelleTab() {
  const modelle = useModelle();
  const { aktualisieren, loeschen, verschieben, anlegen } = useModellMutationen();
  const queryClient = useQueryClient();
  const [dialogOffen, setDialogOffen] = useState(false);
  const [neu, setNeu] = useState({
    typ: "text",
    provider: "openai" as ProviderId,
    technischerName: "",
    anzeigename: "",
    vision: false,
    websuche: false,
  });

  async function vorschlaegeUebernehmen(provider: ProviderId) {
    const vorschlaege = MODELL_VORSCHLAEGE[provider] ?? [];
    for (const v of vorschlaege) await modelleRepository().anlegenWennNeu(v);
    await queryClient.invalidateQueries({ queryKey: MODELLE_KEY });
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Vorschläge übernehmen:</span>
        {(Object.keys(MODELL_VORSCHLAEGE) as ProviderId[]).map((p) => (
          <Button
            key={p}
            variant="outline"
            size="sm"
            onClick={() => void vorschlaegeUebernehmen(p)}
          >
            {PROVIDER.find((x) => x.id === p)?.name ?? p}
          </Button>
        ))}
        <Button size="sm" className="ml-auto" onClick={() => setDialogOffen(true)}>
          <PlusIcon /> Neues Modell
        </Button>
      </div>

      <div className="flex flex-col divide-y rounded-lg border">
        {(modelle.data ?? []).length === 0 && (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            Noch keine Modelle – übernimm oben die Vorschläge eines Anbieters.
          </p>
        )}
        {(modelle.data ?? []).map((m) => (
          <div key={m.id} className="flex items-center gap-3 px-3 py-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="flex items-center gap-2 truncate text-sm font-medium">
                {m.anzeigename}
                <ProviderBadge providerId={m.provider} />
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground uppercase">
                  {m.typ}
                </span>
              </span>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {m.technischerName}
              </span>
            </div>
            {m.typ === "text" && (
              <label className="flex items-center gap-1 text-xs text-muted-foreground">
                Vision
                <Switch
                  checked={m.vision}
                  onCheckedChange={(vision) => aktualisieren.mutate({ id: m.id, vision })}
                  aria-label={`Vision für ${m.anzeigename}`}
                />
              </label>
            )}
            {m.typ === "text" && (
              <label className="flex items-center gap-1 text-xs text-muted-foreground">
                Websuche
                <Switch
                  checked={m.websuche}
                  disabled={m.provider !== "openai"}
                  onCheckedChange={(websuche) => aktualisieren.mutate({ id: m.id, websuche })}
                  aria-label={`Websuche für ${m.anzeigename}`}
                  title={
                    m.provider !== "openai"
                      ? "Websuche läuft über die OpenAI-Responses-API und ist nur für OpenAI-Modelle möglich."
                      : undefined
                  }
                />
              </label>
            )}
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              Aktiv
              <Switch
                checked={m.aktiv}
                onCheckedChange={(aktiv) => aktualisieren.mutate({ id: m.id, aktiv })}
                aria-label={`${m.anzeigename} aktivieren`}
              />
            </label>
            <div className="flex items-center">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Nach oben"
                disabled={verschieben.isPending}
                onClick={() => verschieben.mutate({ id: m.id, richtung: "hoch" })}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Nach unten"
                disabled={verschieben.isPending}
                onClick={() => verschieben.mutate({ id: m.id, richtung: "runter" })}
              >
                <ArrowDownIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`${m.anzeigename} löschen`}
                onClick={() => loeschen.mutate(m.id)}
              >
                <Trash2Icon />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={dialogOffen} onOpenChange={setDialogOffen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Neues Modell</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>Typ</Label>
                <Select value={neu.typ} onValueChange={(typ) => setNeu({ ...neu, typ })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPEN.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Anbieter</Label>
                <Select
                  value={neu.provider}
                  onValueChange={(provider) => setNeu({ ...neu, provider: provider as ProviderId })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVIDER.filter((p) =>
                      ["openai", "azure-openai", "gemini", "xai"].includes(p.id),
                    ).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="neu-technisch">Technischer Name</Label>
              <Input
                id="neu-technisch"
                className="select-text font-mono"
                value={neu.technischerName}
                onChange={(e) => setNeu({ ...neu, technischerName: e.target.value })}
                placeholder="z. B. gpt-5.5-2026-04-23"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="neu-anzeige">Anzeigename</Label>
              <Input
                id="neu-anzeige"
                className="select-text"
                value={neu.anzeigename}
                onChange={(e) => setNeu({ ...neu, anzeigename: e.target.value })}
                placeholder="z. B. GPT-5.5"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOffen(false)}>
              Abbrechen
            </Button>
            <Button
              disabled={!neu.technischerName.trim() || !neu.anzeigename.trim()}
              onClick={() => {
                anlegen.mutate({
                  typ: neu.typ,
                  provider: neu.provider,
                  technischerName: neu.technischerName.trim(),
                  anzeigename: neu.anzeigename.trim(),
                  aktiv: true,
                  vision: neu.vision,
                  websuche: neu.websuche,
                  maxEingabebilder: neu.vision ? 4 : 0,
                });
                setDialogOffen(false);
              }}
            >
              Anlegen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
