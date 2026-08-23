// Vorlesen (6.1): Play/Stopp je Antwort mit Ladezustand; nutzt die Standardstimme.
import { Loader2Icon, SquareIcon, Volume2Icon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { vorleseAbonnieren, vorleseZustand, vorlesen } from "@/app/voice";

export function VorleseKnopf({ kennung, text }: { kennung: string; text: string }) {
  const zustand = useSyncExternalStore(vorleseAbonnieren, vorleseZustand, vorleseZustand);
  const istDiese = zustand.aktiv === kennung;
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={istDiese ? "Vorlesen stoppen" : "Antwort vorlesen"}
      title={istDiese ? "Vorlesen stoppen" : "Antwort vorlesen"}
      onClick={() =>
        void vorlesen(kennung, text).catch((fehler: unknown) =>
          toast.error(fehler instanceof Error ? fehler.message : "Vorlesen fehlgeschlagen."),
        )
      }
    >
      {istDiese && zustand.laedt ? (
        <Loader2Icon className="animate-spin" />
      ) : istDiese ? (
        <SquareIcon />
      ) : (
        <Volume2Icon />
      )}
    </Button>
  );
}
