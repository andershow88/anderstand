// Witz des Tages (3.3): eigener Kanal mit Streaming – Thema rein, Witz raus, Folgerunden möglich.
import { useQueryClient } from "@tanstack/react-query";
import { Composer } from "@/components/chat/composer";
import { NachrichtenListe } from "@/components/chat/nachrichten-liste";
import { sendeNachricht } from "@/app/chat-service";
import { useChatStore } from "@/app/chat-store";
import { useEntwurfEinmal, useSessionRoute } from "@/app/session-route";
import { useNachrichten } from "@/app/verlaeufe";

export function WitzScreen() {
  const queryClient = useQueryClient();
  const { sessionId, setSessionId } = useSessionRoute();
  const nachrichten = useNachrichten(sessionId);
  const laufend = useChatStore((s) => s.laufend);
  const fehler = useChatStore((s) => s.fehler);
  const streamingHier = laufend !== null && laufend.sessionId === sessionId;

  async function senden(text: string) {
    const anfrage =
      sessionId === null
        ? `Erzähle einen kurzen, originellen Witz über: ${text}. Maximal vier Sätze, auf Deutsch, ohne Erklärung.`
        : text;
    const ergebnis = await sendeNachricht(
      queryClient,
      "witz",
      sessionId,
      anfrage,
      [],
      false,
      sessionId === null ? `Witz: ${text}` : undefined,
      setSessionId, // sofort umschalten: der erste Stream ist direkt sichtbar
    );
    setSessionId(ergebnis.sessionId);
  }

  // Thema von der Start-Karte direkt als ersten Witz anfordern
  useEntwurfEinmal(sessionId, (thema) => {
    if (!laufend) senden(thema).catch(() => {});
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {(nachrichten.data?.length ?? 0) === 0 && !streamingHier ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-4xl">😄</p>
            <p className="text-lg font-medium">Witz des Tages</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Gib ein Thema ein – Bütti bastelt einen kurzen Witz daraus.
            </p>
          </div>
        ) : (
          <NachrichtenListe
            nachrichten={nachrichten.data ?? []}
            laufenderText={streamingHier ? (laufend?.text ?? "") : null}
          />
        )}
      </div>
      {fehler && (
        <p role="alert" className="border-t bg-destructive/10 px-6 py-2 text-sm text-destructive">
          {fehler}
        </p>
      )}
      <Composer
        laeuft={Boolean(streamingHier)}
        onSenden={(text) => senden(text)}
        anhaengeErlaubt={false}
        websucheErlaubt={false}
        onStopp={() => laufend?.abbrechen()}
      />
    </div>
  );
}
