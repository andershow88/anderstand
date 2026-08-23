import type { ReactNode } from "react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { AppShell } from "./app-shell";
import { MODULE } from "@/core/shell/module";
import { ChatScreen } from "@/screens/chat-screen";
import { BildstudioScreen } from "@/screens/bildstudio-screen";
import { DokumenteScreen } from "@/screens/dokumente-screen";
import { EinstellungenScreen } from "@/screens/einstellungen-screen";
import { UrlScreen } from "@/screens/url-screen";
import { WitzScreen } from "@/screens/witz-screen";
import { ModulPlatzhalter } from "@/screens/modul-platzhalter";
import { WissensbasisScreen } from "@/screens/wissensbasis-screen";
import { WerkzeugeScreen } from "@/screens/werkzeuge-screen";
import { AuswertungScreen } from "@/screens/auswertung-screen";
import { VoiceScreen } from "@/screens/voice-screen";
import { MailScreen } from "@/screens/mail-screen";
import { HandelsregisterScreen } from "@/screens/handelsregister-screen";
import { SystemScreen } from "@/screens/system-screen";
import { StartScreen } from "@/screens/start-screen";

const wurzel = createRootRoute({ component: AppShell });

const startRoute = createRoute({ getParentRoute: () => wurzel, path: "/", component: StartScreen });

/** Chat mit optionaler Session im Suchparameter (?session=<id>). */
const chatRoute = createRoute({
  getParentRoute: () => wurzel,
  path: "/chat",
  component: ChatScreen,
  validateSearch: (roh: Record<string, unknown>): { session?: number } => {
    const wert = Number(roh.session);
    return Number.isInteger(wert) && wert > 0 ? { session: wert } : {};
  },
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
    component: function ModulRoute() {
      return SCREENS[m.id]?.() ?? <ModulPlatzhalter modulId={m.id} />;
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
