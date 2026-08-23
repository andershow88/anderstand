// Lazy geladene Screens + Rahmen je Route (Route-Splitting, docs/03 §6): Ladezustand
// beim ersten Öffnen und eigene Fehlergrenze, damit ein Screen-Fehler nie die Shell reißt.
// Nur Komponenten-Exporte (React Fast Refresh).
import { useLocation, useNavigate } from "@tanstack/react-router";
import { Suspense, lazy, type ReactNode } from "react";
import { FehlerGrenze } from "@/components/fehler-grenze";
import { Skeleton } from "@/components/ui/skeleton";

export const ChatScreen = lazy(() =>
  import("@/screens/chat-screen").then((m) => ({ default: m.ChatScreen })),
);
export const BildstudioScreen = lazy(() =>
  import("@/screens/bildstudio-screen").then((m) => ({ default: m.BildstudioScreen })),
);
export const DokumenteScreen = lazy(() =>
  import("@/screens/dokumente-screen").then((m) => ({ default: m.DokumenteScreen })),
);
export const EinstellungenScreen = lazy(() =>
  import("@/screens/einstellungen-screen").then((m) => ({ default: m.EinstellungenScreen })),
);
export const UrlScreen = lazy(() =>
  import("@/screens/url-screen").then((m) => ({ default: m.UrlScreen })),
);
export const WitzScreen = lazy(() =>
  import("@/screens/witz-screen").then((m) => ({ default: m.WitzScreen })),
);
export const WissensbasisScreen = lazy(() =>
  import("@/screens/wissensbasis-screen").then((m) => ({ default: m.WissensbasisScreen })),
);
export const WerkzeugeScreen = lazy(() =>
  import("@/screens/werkzeuge-screen").then((m) => ({ default: m.WerkzeugeScreen })),
);
export const AuswertungScreen = lazy(() =>
  import("@/screens/auswertung-screen").then((m) => ({ default: m.AuswertungScreen })),
);
export const VoiceScreen = lazy(() =>
  import("@/screens/voice-screen").then((m) => ({ default: m.VoiceScreen })),
);
export const MailScreen = lazy(() =>
  import("@/screens/mail-screen").then((m) => ({ default: m.MailScreen })),
);
export const HandelsregisterScreen = lazy(() =>
  import("@/screens/handelsregister-screen").then((m) => ({ default: m.HandelsregisterScreen })),
);
export const SystemScreen = lazy(() =>
  import("@/screens/system-screen").then((m) => ({ default: m.SystemScreen })),
);

function ScreenLaedt() {
  return (
    <div className="flex flex-1 flex-col gap-3 px-8 py-8" aria-busy="true" aria-label="Lädt">
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-4 w-80" />
      <Skeleton className="h-40 w-full max-w-2xl" />
    </div>
  );
}

/** Jede Route: Lazy-Screen mit Ladezustand und eigener Fehlergrenze (Reset führt zum Start). */
export function ScreenRahmen({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  // key: Wechsel zu einer anderen Session/Route derselben Komponente setzt die Grenze zurück
  return (
    <FehlerGrenze
      key={`${location.pathname}${location.searchStr}`}
      onReset={() => void navigate({ to: "/" })}
    >
      <Suspense fallback={<ScreenLaedt />}>{children}</Suspense>
    </FehlerGrenze>
  );
}
