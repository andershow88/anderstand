import { Outlet, useRouterState } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { CommandPalette } from "@/components/command-palette";
import { ThemeToggle } from "@/components/theme-toggle";
import { TitleBar } from "@/components/title-bar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { useShellStore } from "./shell-store";
import { modulNachPfad } from "@/core/shell/module";

const SIDEBAR_BREITE = "16rem";
/** Breit genug, dass die Traffic-Lights (x 16–75) auch im eingeklappten Zustand frei bleiben. */
const SIDEBAR_ICON_BREITE = "5.5rem";

/**
 * Grundgerüst: Sidebar (gleitet bei der ersten Aktion ein, ⌘B klappt auf Icon-Breite),
 * deckender Inhaltsbereich mit Kopfzeile, ⌘K-Palette, native Menüleiste.
 */
export function AppShell() {
  const sidebarSichtbar = useShellStore((s) => s.sidebarSichtbar);
  const sidebarOffen = useShellStore((s) => s.sidebarOffen);
  const setSidebarOffen = useShellStore((s) => s.setSidebarOffen);
  const pfad = useRouterState({ select: (s) => s.location.pathname });
  const modul = modulNachPfad(pfad);

  return (
    <SidebarProvider
      open={sidebarOffen}
      onOpenChange={setSidebarOffen}
      className="h-full min-h-0"
      style={
        {
          "--sidebar-width": sidebarSichtbar ? SIDEBAR_BREITE : "0rem",
          "--sidebar-width-icon": sidebarSichtbar ? SIDEBAR_ICON_BREITE : "0rem",
        } as CSSProperties
      }
    >
      <AppSidebar />
      <SidebarInset className="min-h-0 min-w-0">
        <TitleBar insetForTrafficLights={!sidebarSichtbar}>
          {sidebarSichtbar && <SidebarTrigger aria-label="Seitenleiste ein-/ausklappen (⌘B)" />}
          <span className="truncate text-sm font-medium">
            {modul && modul.id !== "start" ? modul.titel : "Anderstand"}
          </span>
          {!sidebarSichtbar && (
            <div className="ml-auto">
              <ThemeToggle />
            </div>
          )}
        </TitleBar>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Outlet />
        </div>
      </SidebarInset>
      <CommandPalette />
    </SidebarProvider>
  );
}
