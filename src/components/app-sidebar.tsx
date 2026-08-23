import { useNavigate, useRouterState } from "@tanstack/react-router";
import { SearchIcon } from "lucide-react";
import { MODUL_ICONS } from "@/components/modul-icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { TitleBar } from "@/components/title-bar";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { useShellStore } from "@/app/shell-store";
import { MODULE, type ModulEintrag } from "@/core/shell/module";
import { cn } from "@/lib/utils";

/**
 * Seitenleiste nach docs/03 §2 (Basis: shadcn Sidebar-Block sidebar-07): Bütti-Kopf + Suche,
 * Verläufe, Module, unten Auswertung/Einstellungen/Theme. Transparent, damit die
 * macOS-Vibrancy durchscheint; auf Icon-Breite einklappbar (⌘B, Rail).
 */
export function AppSidebar() {
  const sidebarSichtbar = useShellStore((s) => s.sidebarSichtbar);
  const setPaletteOffen = useShellStore((s) => s.setPaletteOffen);
  const navigate = useNavigate();
  const pfad = useRouterState({ select: (s) => s.location.pathname });

  const module = MODULE.filter((m) => m.gruppe === "modul");
  const unten = MODULE.filter((m) => m.gruppe === "unten");

  function eintrag(modul: ModulEintrag) {
    const Icon = MODUL_ICONS[modul.id];
    return (
      <SidebarMenuItem key={modul.id}>
        <SidebarMenuButton
          isActive={pfad === modul.pfad}
          tooltip={modul.titel}
          onClick={() => void navigate({ to: modul.pfad })}
        >
          <Icon />
          <span>{modul.titel}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  return (
    <Sidebar
      collapsible="icon"
      className={cn(
        "overflow-hidden",
        // Rand-Utility braucht dieselbe Varianten-Spezifität wie shadcns group-data-[side=left]:border-r
        !sidebarSichtbar && "group-data-[side=left]:border-r-0",
      )}
      // inert nimmt die unsichtbare Sidebar aus Tab-Reihenfolge und Accessibility-Baum
      inert={!sidebarSichtbar}
    >
      <SidebarHeader className="gap-0 p-0">
        <TitleBar insetForTrafficLights className="pr-2">
          <span className="truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">
            Bütti
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            className="ml-auto group-data-[collapsible=icon]:hidden"
            aria-label="Suchen und Befehle (⌘K)"
            title="Suchen und Befehle (⌘K)"
            onClick={() => setPaletteOffen(true)}
          >
            <SearchIcon />
          </Button>
        </TitleBar>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Verläufe</SidebarGroupLabel>
          <SidebarGroupContent>
            <p className="px-2 py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              Noch keine Verläufe.
            </p>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Module</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{module.map(eintrag)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          {unten.map(eintrag)}
          <SidebarMenuItem className="flex items-center justify-between px-2 py-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
            <span className="text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              Darstellung
            </span>
            <ThemeToggle />
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
