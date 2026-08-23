// Gemeinsame Session-/Entwurf-Mechanik aller Chat-artigen Screens: Die Route (?session=<id>)
// ist die einzige Wahrheit für die offene Session – so öffnet die Verlaufsliste jeden Kanal,
// auch wenn der Screen bereits gemountet ist. Der Start-Karten-Entwurf wird genau einmal
// übernommen und dabei geleert.
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useRef } from "react";
import { useShellStore } from "./shell-store";

export interface SessionRoute {
  sessionId: number | null;
  /** Session in die Route schreiben (replace) – null entfernt den Parameter. */
  setSessionId: (id: number | null) => void;
}

export function useSessionRoute(): SessionRoute {
  const suche = useSearch({ strict: false }) as { session?: number };
  const navigate = useNavigate();
  const sessionId = suche.session ?? null;
  const setSessionId = useCallback(
    (id: number | null) => {
      void navigate({
        to: ".",
        search: id === null ? {} : { session: id },
        replace: true,
      } as never);
    },
    [navigate],
  );
  return { sessionId, setSessionId };
}

/**
 * Übernimmt den Entwurf der Start-Karte einmalig beim ersten Rendern (nur wenn keine Session
 * offen ist) und leert ihn – der Aufrufer entscheidet, ob er sendet oder vorbefüllt.
 */
export function useEntwurfEinmal(sessionId: number | null, uebernehmen: (text: string) => void) {
  const uebernommen = useRef(false);
  const fn = useRef(uebernehmen);
  useEffect(() => {
    fn.current = uebernehmen;
  });
  useEffect(() => {
    if (uebernommen.current) return;
    if (sessionId !== null) {
      // Mit offener Session gemountet (Verlauf angeklickt): ein liegen gebliebener Entwurf
      // würde sonst irgendwann von einem anderen Screen ausgeführt
      useShellStore.getState().setEntwurf("");
      return;
    }
    const entwurf = useShellStore.getState().entwurf.trim();
    if (!entwurf) return;
    uebernommen.current = true;
    useShellStore.getState().setEntwurf("");
    fn.current(entwurf);
  }, [sessionId]);
}
