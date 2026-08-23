import { useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Composer } from "@/components/chat/composer";
import { NachrichtenListe } from "@/components/chat/nachrichten-liste";
import { useChatStore } from "@/app/chat-store";
import { sendeNachricht } from "@/app/chat-service";
import { useShellStore } from "@/app/shell-store";
import { useNachrichten } from "@/app/verlaeufe";

const route = getRouteApi("/chat");

/** Chat mit Bütti (1.2): Verlauf, Streaming-Antwort, Stopp, Kosten je Antwort. */
export function ChatScreen() {
  const { session } = route.useSearch();
  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const sessionId = session ?? null;

  const nachrichten = useNachrichten(sessionId);
  const laufend = useChatStore((s) => s.laufend);
  const fehler = useChatStore((s) => s.fehler);
  const setFehler = useChatStore((s) => s.setFehler);

  const entwurf = useShellStore((s) => s.entwurf);
  const setEntwurf = useShellStore((s) => s.setEntwurf);
  const entwurfGesendet = useRef(false);

  async function senden(
    text: string,
    bilder: import("@/lib/anhaenge").NeuerBildAnhang[] = [],
    websuche = false,
  ) {
    setFehler(null);
    try {
      // Sofort nach der Sessionanlage navigieren: so ist die eigene Nachricht während
      // der ersten Antwort sichtbar und streamingHier kann strikt vergleichen.
      await sendeNachricht(
        queryClient,
        "chat",
        sessionId,
        text,
        bilder,
        websuche,
        undefined,
        (id) => void navigate({ search: { session: id }, replace: true }),
      );
    } catch (fehler) {
      setFehler(fehler instanceof Error ? fehler.message : "Unbekannter Fehler.");
      throw fehler; // Composer behält daraufhin die Eingabe
    }
  }

  // Entwurf von der Start-Eingabekarte automatisch absenden (erste Aktion)
  useEffect(() => {
    if (sessionId === null && entwurf.trim() && !entwurfGesendet.current && !laufend) {
      entwurfGesendet.current = true;
      const text = entwurf;
      setEntwurf("");
      senden(text).catch(() => {}); // Fehler zeigt das Banner über setFehler
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bewusst nur beim ersten Rendern
  }, []);

  const streamingHier = laufend !== null && laufend.sessionId === sessionId;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {(nachrichten.data?.length ?? 0) === 0 && !streamingHier ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-lg font-medium">Neuer Chat</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Stelle Bütti deine Frage – Antworten streamen live, ⌘N beginnt einen neuen Chat.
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
        onSenden={(text, bilder, websuche) => senden(text, bilder, websuche)}
        onStopp={() => laufend?.abbrechen()}
      />
    </div>
  );
}
