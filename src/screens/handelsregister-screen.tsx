// Handelsregister (6.6): Suche mit Debounce, Detail-Dashboard, Gesellschafter (Lazy),
// Credits-Karte mit Warnschwellen – Abrufe kosten Credits und passieren nur nach Klick.
import { useQueryClient } from "@tanstack/react-query";
import { BuildingIcon, Loader2Icon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { mitRegisterLog, openRegisterClient, useRegisterCredits } from "@/app/register";
import {
  CREDITS_DETAILS,
  CREDITS_DETAILS_ECHTZEIT,
  CREDITS_GESELLSCHAFTER,
  centZuEur,
  type FirmaDetails,
  type Gesellschafter,
  type SuchTreffer,
} from "@/core/register/openregister";

function firmenname(details: FirmaDetails): string {
  if (typeof details.name === "string") return details.name;
  return details.name?.name ?? details.id;
}

function zweck(details: FirmaDetails): string | null {
  if (typeof details.purpose === "string") return details.purpose;
  return details.purpose?.purpose ?? null;
}

export function HandelsregisterScreen() {
  const queryClient = useQueryClient();
  const credits = useRegisterCredits();
  const [begriff, setBegriff] = useState("");
  const [treffer, setTreffer] = useState<SuchTreffer[]>([]);
  const [sucht, setSucht] = useState(false);
  const [gewaehlt, setGewaehlt] = useState<SuchTreffer | null>(null);
  const [details, setDetails] = useState<FirmaDetails | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [gesellschafter, setGesellschafter] = useState<Gesellschafter[] | null>(null);
  const suchLauf = useRef(0);
  const letzteAnfrage = useRef("");

  // Bei kurzem Begriff keine Treffer zeigen (abgeleitet statt setState im Effekt)
  const sichtbareTreffer = begriff.trim().length >= 3 ? treffer : [];

  // 350-ms-Debounce wie die Referenz – jede Suche kostet 1 Credit, identische Begriffe
  // (Leerzeichen angehängt, Backspace + gleicher Buchstabe) werden nicht erneut gesucht
  const suchbegriff = begriff.trim();
  useEffect(() => {
    if (suchbegriff.length < 3 || suchbegriff === letzteAnfrage.current) return;
    const lauf = ++suchLauf.current;
    const timer = setTimeout(() => {
      setSucht(true);
      void mitRegisterLog("suche", () => openRegisterClient().suche(suchbegriff))
        .then((ergebnis) => {
          if (suchLauf.current === lauf) {
            letzteAnfrage.current = suchbegriff;
            setTreffer(ergebnis.slice(0, 8));
          }
        })
        .catch((fehler: unknown) => {
          if (suchLauf.current === lauf) {
            toast.error(fehler instanceof Error ? fehler.message : "Suche fehlgeschlagen.");
          }
        })
        .finally(() => {
          if (suchLauf.current === lauf) setSucht(false);
          void queryClient.invalidateQueries({ queryKey: ["register", "credits"] });
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [suchbegriff, queryClient]);

  async function laden(echtzeit: boolean) {
    if (!gewaehlt || laedt) return;
    setLaedt(true);
    setGesellschafter(null);
    try {
      const daten = await mitRegisterLog(echtzeit ? "details-echtzeit" : "details", () =>
        openRegisterClient().details(gewaehlt.company_id, echtzeit),
      );
      setDetails(daten);
    } catch (fehler) {
      toast.error(fehler instanceof Error ? fehler.message : "Abruf fehlgeschlagen.");
    } finally {
      setLaedt(false);
      void queryClient.invalidateQueries({ queryKey: ["register", "credits"] });
    }
  }

  async function gesellschafterLaden() {
    if (!details || laedt) return;
    setLaedt(true);
    try {
      const daten = await mitRegisterLog("gesellschafter", () =>
        openRegisterClient().gesellschafter(details.id),
      );
      setGesellschafter(daten);
    } catch (fehler) {
      toast.error(fehler instanceof Error ? fehler.message : "Abruf fehlgeschlagen.");
    } finally {
      setLaedt(false);
      void queryClient.invalidateQueries({ queryKey: ["register", "credits"] });
    }
  }

  const rest = credits.data?.remaining_credits;
  const monat = credits.data?.monthly_credits ?? 500;
  const verbraucht = credits.data?.used_credits ?? (rest !== undefined ? monat - rest : undefined);
  const anteil =
    verbraucht !== undefined && monat > 0 ? Math.min(100, (verbraucht / monat) * 100) : null;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-6">
        <h1 className="text-xl font-semibold tracking-tight">Handelsregister</h1>

        <Card>
          <CardContent className="flex flex-col gap-1 py-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">openregister.de-Credits</span>
              <span className="tabular-nums">
                {rest !== undefined
                  ? `${rest} verbleibend`
                  : credits.isError
                    ? "nicht abrufbar"
                    : "…"}
              </span>
            </div>
            {anteil !== null && (
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full ${anteil >= 90 ? "bg-destructive" : anteil >= 70 ? "bg-amber-500" : "bg-primary"}`}
                  style={{ width: `${anteil}%` }}
                />
              </div>
            )}
            <p className="text-[10px] text-muted-foreground">
              Suche 1 Credit · Registerdaten {CREDITS_DETAILS} · Live {CREDITS_DETAILS_ECHTZEIT} ·
              Gesellschafter {CREDITS_GESELLSCHAFTER}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Firmensuche</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <div className="relative">
              <SearchIcon className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                className="pl-8 select-text"
                placeholder="Firmenname (mind. 3 Zeichen, 1 Credit je Suche)…"
                aria-label="Firmenname"
                value={begriff}
                onChange={(e) => setBegriff(e.target.value)}
              />
              {sucht && (
                <Loader2Icon className="absolute top-2.5 right-2.5 size-4 animate-spin text-muted-foreground" />
              )}
            </div>
            {sichtbareTreffer.length > 0 && (
              <ul className="divide-y rounded-lg border" role="listbox" aria-label="Suchtreffer">
                {sichtbareTreffer.map((t) => (
                  <li key={t.company_id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={gewaehlt?.company_id === t.company_id}
                      className={`flex w-full flex-col px-3 py-2 text-left hover:bg-accent/40 ${gewaehlt?.company_id === t.company_id ? "bg-accent/60" : ""}`}
                      onClick={() => {
                        setGewaehlt(t);
                        setDetails(null);
                        setGesellschafter(null);
                      }}
                    >
                      <span className="text-sm font-medium">{t.name}</span>
                      <span className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        {t.register_number && (
                          <span>
                            {t.register_type} {t.register_number}
                          </span>
                        )}
                        {t.legal_form && <span>{t.legal_form}</span>}
                        {t.register_court && <span>{t.register_court}</span>}
                        {t.active === false && <Badge variant="destructive">inaktiv</Badge>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {gewaehlt && !details && (
              <Button className="self-start" disabled={laedt} onClick={() => void laden(false)}>
                {laedt && <Loader2Icon className="animate-spin" />}
                Registerdaten laden ({CREDITS_DETAILS} Credits)
              </Button>
            )}
          </CardContent>
        </Card>

        {details && (
          <Card>
            <CardHeader className="flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BuildingIcon className="size-4" /> {firmenname(details)}
                </CardTitle>
                <p className="flex flex-wrap gap-2 pt-1 text-xs text-muted-foreground">
                  {details.status && (
                    <Badge variant={details.status === "active" ? "default" : "destructive"}>
                      {details.status === "active" ? "aktiv" : details.status}
                    </Badge>
                  )}
                  {details.legal_form && <span>{details.legal_form}</span>}
                  {details.register?.register_number && (
                    <span>
                      {details.register.register_type} {details.register.register_number} ·{" "}
                      {details.register.register_court}
                    </span>
                  )}
                  {details.incorporated_at && <span>eingetragen {details.incorporated_at}</span>}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={laedt}
                title={`Live vom Registergericht (${CREDITS_DETAILS_ECHTZEIT} Credits)`}
                onClick={() => void laden(true)}
              >
                <RefreshCwIcon /> Live ({CREDITS_DETAILS_ECHTZEIT})
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {(details.insolvencies?.length ?? 0) > 0 && (
                <p
                  role="alert"
                  className="rounded border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  Insolvenzverfahren: {details.insolvencies![0].current_status ?? "bekannt"}
                  {details.insolvencies![0].court ? ` (${details.insolvencies![0].court})` : ""}
                </p>
              )}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Sitz &amp; Anschrift</p>
                  <p className="text-sm">
                    {(details.address?.formatted_value ??
                      [
                        [details.address?.street, details.address?.house_number]
                          .filter(Boolean)
                          .join(" "),
                        [details.address?.postal_code, details.address?.city]
                          .filter(Boolean)
                          .join(" "),
                      ]
                        .filter(Boolean)
                        .join(", ")) ||
                      "–"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Kapital</p>
                  <p className="text-sm">
                    {details.capital?.amount !== undefined
                      ? `${details.capital.amount.toLocaleString("de-DE")} ${details.capital.currency ?? "EUR"}`
                      : "–"}
                  </p>
                </div>
              </div>
              {zweck(details) && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Unternehmensgegenstand
                  </p>
                  <p className="text-sm">{zweck(details)}</p>
                </div>
              )}
              {(details.representation?.length ?? 0) > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Vertretung &amp; Geschäftsführung
                  </p>
                  <ul className="flex flex-col gap-1 pt-1">
                    {details.representation!.slice(0, 12).map((v, i) => (
                      <li key={i} className="text-sm">
                        {v.name ??
                          v.legal_person?.name ??
                          [v.natural_person?.first_name, v.natural_person?.last_name]
                            .filter(Boolean)
                            .join(" ")}
                        {v.role && (
                          <span className="pl-2 text-xs text-muted-foreground">{v.role}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {(details.indicators?.length ?? 0) > 0 && (
                <div className="overflow-x-auto">
                  <p className="pb-1 text-xs font-medium text-muted-foreground">
                    Finanzkennzahlen (Bundesanzeiger)
                  </p>
                  <table className="w-full text-xs tabular-nums">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-1 pr-2 font-medium">Jahr</th>
                        <th className="px-2 py-1 text-right font-medium">Bilanzsumme</th>
                        <th className="px-2 py-1 text-right font-medium">Umsatz</th>
                        <th className="px-2 py-1 text-right font-medium">Jahresergebnis</th>
                        <th className="py-1 pl-2 text-right font-medium">Mitarbeitende</th>
                      </tr>
                    </thead>
                    <tbody>
                      {details.indicators!.slice(0, 5).map((k, i) => (
                        <tr key={i} className="border-b border-border/50">
                          <td className="py-1 pr-2">{k.financial_year ?? k.date ?? "–"}</td>
                          <td className="px-2 py-1 text-right">
                            {centZuEur(k.balance_sheet_total)}
                          </td>
                          <td className="px-2 py-1 text-right">{centZuEur(k.revenue)}</td>
                          <td className="px-2 py-1 text-right">{centZuEur(k.net_income)}</td>
                          <td className="py-1 pl-2 text-right">{k.employees ?? "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div>
                <p className="pb-1 text-xs font-medium text-muted-foreground">Gesellschafter</p>
                {gesellschafter === null ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={laedt}
                    onClick={() => void gesellschafterLaden()}
                  >
                    Laden ({CREDITS_GESELLSCHAFTER} Credits)
                  </Button>
                ) : gesellschafter.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Keine Angaben verfügbar.</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {gesellschafter.map((g, i) => (
                      <li key={i} className="text-sm">
                        {g.name ?? "–"}
                        <span className="pl-2 text-xs text-muted-foreground">
                          {[
                            g.relation_type,
                            g.percentage_share !== undefined ? `${g.percentage_share} %` : null,
                            g.nominal_share !== undefined
                              ? `${g.nominal_share.toLocaleString("de-DE")} EUR`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
