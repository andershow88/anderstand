import { RouterProvider } from "@tanstack/react-router";
import { useEffect } from "react";
import { installAppMenu, type MenuAktionen } from "@/app/menu";
import { router } from "@/app/router";
import { installShortcuts } from "@/app/shortcuts";
import { useShellStore } from "@/app/shell-store";
import { ThemeProvider } from "@/app/theme-provider";
import type { ThemeSpeicher } from "@/app/theme-speicher";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ThemeChoice } from "@/core/theme/theme";
import { modulNachId } from "@/core/shell/module";
import { showMainWindow } from "@/lib/window";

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
    <ThemeProvider anfangswahl={anfangsTheme} speicher={themeSpeicher}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
      </TooltipProvider>
    </ThemeProvider>
  );
}
