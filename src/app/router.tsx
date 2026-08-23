import type { ReactNode } from "react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { AppShell } from "./app-shell";
import { MODULE } from "@/core/shell/module";
import { EinstellungenScreen } from "@/screens/einstellungen-screen";
import { ModulPlatzhalter } from "@/screens/modul-platzhalter";
import { StartScreen } from "@/screens/start-screen";

const wurzel = createRootRoute({ component: AppShell });

const startRoute = createRoute({ getParentRoute: () => wurzel, path: "/", component: StartScreen });

/** Module mit fertigem Screen; alle übrigen zeigen den Platzhalter mit Plan-Aufgabe. */
const SCREENS: Partial<Record<(typeof MODULE)[number]["id"], () => ReactNode>> = {
  einstellungen: () => <EinstellungenScreen />,
};

const modulRouten = MODULE.filter((m) => m.id !== "start").map((m) =>
  createRoute({
    getParentRoute: () => wurzel,
    path: m.pfad,
    component: function ModulRoute() {
      return SCREENS[m.id]?.() ?? <ModulPlatzhalter modulId={m.id} />;
    },
  }),
);

const routeTree = wurzel.addChildren([startRoute, ...modulRouten]);

/** Desktop-App ohne Adresszeile: Verlauf im Speicher, Start auf „/“. */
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
