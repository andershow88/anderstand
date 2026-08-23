import { PROVIDER_FARBEN } from "@/core/modelle/vorschlaege";
import { PROVIDER } from "@/core/provider/provider";
import type { ProviderId } from "@/core/provider/provider";

/** Farbpunkt + Name des Anbieters (Merkuly-Badge-Idee). */
export function ProviderBadge({
  providerId,
  nurPunkt = false,
}: {
  providerId: string;
  nurPunkt?: boolean;
}) {
  const eintrag = PROVIDER.find((p) => p.id === providerId);
  const farbe = PROVIDER_FARBEN[providerId as ProviderId] ?? "#9ca3af";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: farbe }} />
      {!nurPunkt && (eintrag?.name ?? providerId)}
    </span>
  );
}
