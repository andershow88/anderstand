import type { ReactNode } from "react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { AppShell } from "./app-shell";
import { MODULE } from "@/core/shell/module";
import { ModulPlatzhalter } from "@/screens/modul-platzhalter";
import { StartScreen } from "@/screens/start-screen";
import {
  AuswertungScreen,
  BildstudioScreen,
  ChatScreen,
  DokumenteScreen,
  EinstellungenScreen,
  HandelsregisterScreen,
  MailScreen,
  ScreenRahmen,
  SystemScreen,
  UrlScreen,
  VoiceScreen,
  WerkzeugeScreen,
  WissensbasisScreen,
  WitzScreen,
} from "./screen-rahmen";

const wurzel = createRootRoute({ component: AppShell });

const startRoute = createRoute({ getParentRoute: () => wurzel, path: "/", component: StartScreen });

/** Optionale Session im Suchparameter (?session=<id>) – auf allen Modul-Routen gleich. */
function sessionSuche(roh: Record<string, unknown>): { session?: number } {
  const wert = Number(roh.session);
  return Number.isInteger(wert) && wert > 0 ? { session: wert } : {};
}

const chatRoute = createRoute({
  getParentRoute: () => wurzel,
  path: "/chat",
  component: () => (
    <ScreenRahmen>
      <ChatScreen />
    </ScreenRahmen>
  ),
  validateSearch: sessionSuche,
});

/** Module mit fertigem Screen; alle übrigen zeigen den Platzhalter mit Plan-Aufgabe. */
const SCREENS: Partial<Record<(typeof MODULE)[number]["id"], () => ReactNode>> = {
  einstellungen: () => <EinstellungenScreen />,
  dokumente: () => <DokumenteScreen />,
  url: () => <UrlScreen />,
  bildstudio: () => <BildstudioScreen />,
  witz: () => <WitzScreen />,
  wissensbasis: () => <WissensbasisScreen />,
  werkzeuge: () => <WerkzeugeScreen />,
  auswertung: () => <AuswertungScreen />,
  voice: () => <VoiceScreen />,
  mail: () => <MailScreen />,
  handelsregister: () => <HandelsregisterScreen />,
  system: () => <SystemScreen />,
};

const modulRouten = MODULE.filter((m) => m.id !== "start" && m.id !== "chat").map((m) =>
  createRoute({
    getParentRoute: () => wurzel,
    path: m.pfad,
    validateSearch: sessionSuche,
    component: function ModulRoute() {
      return (
        <ScreenRahmen>{SCREENS[m.id]?.() ?? <ModulPlatzhalter modulId={m.id} />}</ScreenRahmen>
      );
    },
  }),
);

const routeTree = wurzel.addChildren([startRoute, chatRoute, ...modulRouten]);

/** Desktop-App ohne Adresszeile: Verlauf im Speicher, Start auf „/". */
export const router = createRouter({
  routeTree,
  history: createMemoryHistory({ initialEntries: ["/"] }),
  defaultPreload: false,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
