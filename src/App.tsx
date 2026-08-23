import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useEffect } from "react";
import { installAppMenu, type MenuAktionen } from "@/app/menu";
import { router } from "@/app/router";
import { installShortcuts } from "@/app/shortcuts";
import { wissensbasisStartHygiene } from "@/app/wissensbasis";
import { useShellStore } from "@/app/shell-store";
import { ThemeProvider } from "@/app/theme-provider";
import type { ThemeSpeicher } from "@/app/theme-speicher";
import { Toaster } from "sonner";
import { FehlerGrenze } from "@/components/fehler-grenze";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ThemeChoice } from "@/core/theme/theme";
import { modulNachId } from "@/core/shell/module";
import { showMainWindow } from "@/lib/window";

// Lokale Datenbank statt Server: Abfragen veralten nicht von allein
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, retry: false } },
});

export default function App({
  anfangsTheme,
  themeSpeicher,
}: {
  anfangsTheme: ThemeChoice;
  themeSpeicher: ThemeSpeicher;
}) {
  // Fenster startet unsichtbar (tauri.conf.json) und wird nach dem ersten Commit gezeigt.
  // Kein requestAnimationFrame davor: In einer unsichtbaren WKWebView feuert rAF nicht –
  // das Fenster würde sonst nie erscheinen.
  useEffect(() => {
    void showMainWindow().catch((error: unknown) => {
      console.warn("Fenster konnte nicht angezeigt werden:", error);
    });
    // Start-Hygiene: verwaiste Jobs/Index-Läufe aus früheren Sitzungen aufräumen
    void wissensbasisStartHygiene().catch((error: unknown) => {
      console.warn("Job-Aufräumen fehlgeschlagen:", error);
    });
  }, []);

  // Menüleiste (Tauri) bzw. Tastatur-Fallback (Browser) – Aktionen laufen über Store + Router.
  useEffect(() => {
    const aktionen: MenuAktionen = {
      neuerChat: () => {
        useShellStore.getState().neuerChat();
        void router.navigate({ to: "/" });
      },
      einstellungen: () => {
        useShellStore.getState().zeigeSidebar();
        void router.navigate({ to: modulNachId("einstellungen").pfad });
      },
      befehle: () =>
        useShellStore.getState().setPaletteOffen(!useShellStore.getState().paletteOffen),
      seitenleiste: () => useShellStore.getState().toggleSidebar(),
    };
    void installAppMenu(aktionen).catch((error: unknown) => {
      console.warn("Menüleiste konnte nicht erstellt werden:", error);
    });
    return installShortcuts(aktionen);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider anfangswahl={anfangsTheme} speicher={themeSpeicher}>
        <TooltipProvider delayDuration={300}>
          <FehlerGrenze onReset={() => void router.navigate({ to: "/" })}>
            <RouterProvider router={router} />
          </FehlerGrenze>
          <Toaster position="bottom-right" theme="system" />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
