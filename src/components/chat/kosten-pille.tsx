// Kosten-Pille je Antwort (docs/03 §3): Tokens und – falls bekannt – Preis.
import { berechnePreisUsd } from "@/core/pricing/preise";
import type { ProviderId } from "@/core/provider/provider";

export function KostenPille({
  provider,
  modell,
  tokensEingabe,
  tokensAusgabe,
  tokensCache,
}: {
  provider: string | null;
  modell: string | null;
  tokensEingabe: number | null;
  tokensAusgabe: number | null;
  tokensCache: number | null;
}) {
  if (tokensEingabe === null && tokensAusgabe === null) return null;
  const preis =
    provider && modell
      ? berechnePreisUsd(provider as ProviderId, modell, {
          eingabe: tokensEingabe ?? 0,
          ausgabe: tokensAusgabe ?? 0,
          cacheTreffer: tokensCache ?? 0,
        })
      : null;
  const teile = [
    `${(tokensEingabe ?? 0).toLocaleString("de-DE")} → ${(tokensAusgabe ?? 0).toLocaleString("de-DE")} Tokens`,
  ];
  if (preis !== null) {
    teile.push(
      preis === 0
        ? "0 $"
        : `${preis.toLocaleString("de-DE", { minimumFractionDigits: 4, maximumFractionDigits: 6 })} $`,
    );
  }
  return (
    <span className="rounded-full border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
      {teile.join(" · ")}
    </span>
  );
}
