// Auswertung (7.1) im ccusage-Stil: KPIs, Zeitreihe, dichte Tabellen mit Drill-down, Budget.
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { DownloadIcon } from "lucide-react";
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
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  useBudget,
  useBudgetSetzen,
  useDrilldown,
  useKpis,
  useMonatskosten,
  useProFeature,
  useProModell,
  useProTag,
  type Zeitraum,
} from "@/app/auswertung";
import type { GruppenZeile } from "@/db/repositories/request-log";
import { werkzeugErgebnisSpeichern } from "@/lib/werkzeug-export";
import { csvFeld } from "@/core/export/session-export";

const usd = (wert: number) =>
  wert.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const zahl = (wert: number) => wert.toLocaleString("de-DE");

function KpiKachel({ titel, wert, detail }: { titel: string; wert: string; detail?: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-0.5 py-1">
        <span className="text-xs text-muted-foreground">{titel}</span>
        <span className="text-xl font-semibold tabular-nums">{wert}</span>
        {detail && <span className="text-[11px] text-muted-foreground">{detail}</span>}
      </CardContent>
    </Card>
  );
}

function GruppenTabelle({
  zeilen,
  spaltenTitel,
  onZeile,
  aktiv,
}: {
  zeilen: GruppenZeile[];
  spaltenTitel: string;
  onZeile?: (schluessel: string) => void;
  aktiv?: string | null;
}) {
  const summe = zeilen.reduce(
    (s, z) => ({
      anfragen: s.anfragen + z.anfragen,
      eingabe: s.eingabe + z.tokensEingabe,
      ausgabe: s.ausgabe + z.tokensAusgabe,
      cache: s.cache + z.tokensCache,
      kosten: s.kosten + z.kostenUsd,
    }),
    { anfragen: 0, eingabe: 0, ausgabe: 0, cache: 0, kosten: 0 },
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th className="py-1.5 pr-2 font-medium">{spaltenTitel}</th>
            <th className="px-2 py-1.5 text-right font-medium">Anfragen</th>
            <th className="px-2 py-1.5 text-right font-medium">Eingabe</th>
            <th className="px-2 py-1.5 text-right font-medium">Ausgabe</th>
            <th className="px-2 py-1.5 text-right font-medium">Cache</th>
            <th className="py-1.5 pl-2 text-right font-medium">Kosten ($)</th>
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z) => (
            <tr
              key={z.schluessel}
              className={`border-b border-border/50 ${aktiv === z.schluessel ? "bg-accent/60" : ""}`}
            >
              <td className="max-w-48 truncate py-1 pr-2 font-mono">
                {onZeile ? (
                  <button
                    type="button"
                    className="w-full truncate text-left hover:underline focus-visible:underline"
                    aria-pressed={aktiv === z.schluessel}
                    aria-label={`Drill-down für ${z.schluessel}`}
                    onClick={() => onZeile(z.schluessel)}
                  >
                    {z.schluessel}
                  </button>
                ) : (
                  z.schluessel
                )}
              </td>
              <td className="px-2 py-1 text-right">{zahl(z.anfragen)}</td>
              <td className="px-2 py-1 text-right">{zahl(z.tokensEingabe)}</td>
              <td className="px-2 py-1 text-right">{zahl(z.tokensAusgabe)}</td>
              <td className="px-2 py-1 text-right">{zahl(z.tokensCache)}</td>
              <td className="py-1 pl-2 text-right">{usd(z.kostenUsd)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-medium">
            <td className="py-1.5 pr-2">Summe</td>
            <td className="px-2 py-1.5 text-right">{zahl(summe.anfragen)}</td>
            <td className="px-2 py-1.5 text-right">{zahl(summe.eingabe)}</td>
            <td className="px-2 py-1.5 text-right">{zahl(summe.ausgabe)}</td>
            <td className="px-2 py-1.5 text-right">{zahl(summe.cache)}</td>
            <td className="py-1.5 pl-2 text-right">{usd(summe.kosten)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

const CHART_KONFIG = {
  kostenUsd: { label: "Kosten ($)", color: "var(--chart-1)" },
} satisfies ChartConfig;

function csvExport(zeilen: GruppenZeile[], spalte: string): Uint8Array {
  const kopf = `${spalte};Anfragen;Tokens Eingabe;Tokens Ausgabe;Tokens Cache;Kosten USD`;
  const rumpf = zeilen.map((z) =>
    [
      csvFeld(z.schluessel),
      z.anfragen,
      z.tokensEingabe,
      z.tokensAusgabe,
      z.tokensCache,
      z.kostenUsd.toFixed(6).replace(".", ","),
    ].join(";"),
  );
  return new TextEncoder().encode("\ufeff" + [kopf, ...rumpf].join("\r\n"));
}

export function AuswertungScreen() {
  const [zeitraum, setZeitraum] = useState<Zeitraum>("30");
  const [drillFeature, setDrillFeature] = useState<string | null>(null);
  const kpis = useKpis(zeitraum);
  const tage = useProTag(zeitraum === "alle" ? 90 : Number(zeitraum));
  const modelle = useProModell(zeitraum);
  const features = useProFeature(zeitraum);
  const drilldown = useDrilldown(drillFeature, zeitraum);
  const budget = useBudget();
  const budgetSetzen = useBudgetSetzen();
  const monat = useMonatskosten();
  const [budgetEingabe, setBudgetEingabe] = useState("");

  const budgetAnteil =
    budget.data && monat.data ? Math.min(100, (monat.data.kostenUsd / budget.data) * 100) : null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 px-6 py-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold tracking-tight">Auswertung</h1>
          <Select value={zeitraum} onValueChange={(z) => setZeitraum(z as Zeitraum)}>
            <SelectTrigger className="w-36" aria-label="Zeitraum">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 Tage</SelectItem>
              <SelectItem value="30">30 Tage</SelectItem>
              <SelectItem value="90">90 Tage</SelectItem>
              <SelectItem value="alle">Gesamt</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <KpiKachel
            titel="Kosten"
            wert={`$${usd(kpis.data?.kostenUsd ?? 0)}`}
            detail={`${zahl(kpis.data?.anfragen ?? 0)} Anfragen`}
          />
          <KpiKachel
            titel="Tokens Eingabe"
            wert={zahl(kpis.data?.tokensEingabe ?? 0)}
            detail={`davon Cache ${zahl(kpis.data?.tokensCache ?? 0)}`}
          />
          <KpiKachel titel="Tokens Ausgabe" wert={zahl(kpis.data?.tokensAusgabe ?? 0)} />
          <KpiKachel
            titel="Fehlerquote"
            wert={
              kpis.data && kpis.data.anfragen > 0
                ? `${((kpis.data.fehler / kpis.data.anfragen) * 100).toFixed(1)} %`
                : "–"
            }
            detail={`${zahl(kpis.data?.fehler ?? 0)} fehlgeschlagen`}
          />
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Kosten je Tag{zeitraum === "alle" ? " (letzte 90 Tage)" : ""}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(tage.data?.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Noch keine Anfragen im Zeitraum.
              </p>
            ) : (
              <ChartContainer config={CHART_KONFIG} className="h-48 w-full">
                <BarChart data={tage.data ?? []}>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="tag"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(t: string) => t.slice(5)}
                  />
                  <YAxis tickLine={false} axisLine={false} width={48} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="kostenUsd" fill="var(--color-kostenUsd)" radius={3} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Nach Modell / Aktion</CardTitle>
            <Button
              variant="outline"
              size="sm"
              disabled={(modelle.data?.length ?? 0) === 0}
              onClick={() =>
                void werkzeugErgebnisSpeichern(
                  "auswertung-modelle.csv",
                  "CSV",
                  ["csv"],
                  csvExport(modelle.data ?? [], "Modell / Aktion"),
                )
              }
            >
              <DownloadIcon /> CSV
            </Button>
          </CardHeader>
          <CardContent>
            {/* Voice/Register protokollieren die Aktion (tts, klonen, suche …) statt eines Modells */}
            <GruppenTabelle zeilen={modelle.data ?? []} spaltenTitel="Modell / Aktion" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nach Funktion (Klick für Drill-down)</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <GruppenTabelle
              zeilen={features.data ?? []}
              spaltenTitel="Funktion"
              aktiv={drillFeature}
              onZeile={(f) => setDrillFeature(drillFeature === f ? null : f)}
            />
            {drillFeature && (
              <div className="rounded-lg border bg-muted/20 p-3">
                <p className="pb-2 text-xs font-medium">Modelle in „{drillFeature}"</p>
                <GruppenTabelle zeilen={drilldown.data ?? []} spaltenTitel="Modell / Aktion" />
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Monatsbudget</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {budget.data !== null && budget.data !== undefined && budgetAnteil !== null ? (
              <>
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(budgetAnteil)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Budget-Auslastung"
                  className="h-2 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={`h-full ${budgetAnteil >= 90 ? "bg-destructive" : "bg-primary"}`}
                    style={{ width: `${budgetAnteil}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  ${usd(monat.data?.kostenUsd ?? 0)} von ${usd(budget.data)} in diesem Monat (
                  {budgetAnteil.toFixed(0)} %)
                </p>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Kein Budget gesetzt.</p>
            )}
            <div className="flex gap-2">
              <Input
                className="w-40 select-text"
                type="number"
                min={0}
                step="0.5"
                placeholder="Budget in USD"
                aria-label="Monatsbudget in USD"
                value={budgetEingabe}
                onChange={(e) => setBudgetEingabe(e.target.value)}
              />
              <Button
                variant="outline"
                size="sm"
                disabled={!budgetEingabe || Number(budgetEingabe) <= 0}
                onClick={() => {
                  budgetSetzen.mutate(Number(budgetEingabe));
                  setBudgetEingabe("");
                }}
              >
                Setzen
              </Button>
              {budget.data != null && (
                <Button variant="ghost" size="sm" onClick={() => budgetSetzen.mutate(null)}>
                  Entfernen
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
