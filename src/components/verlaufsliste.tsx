// Verläufe in der Sidebar (1.1): gruppiert nach Heute/Gestern/7 Tage, umbenennen/löschen.
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import { MODUL_ICONS } from "@/components/modul-icons";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { useShellStore } from "@/app/shell-store";
import { useVerlaeufe, useVerlaufLoeschen, useVerlaufUmbenennen } from "@/app/verlaeufe";
import { gruppiere } from "@/core/chat/verlaufsgruppen";
import { toast } from "sonner";
import { sessionExportieren } from "@/lib/export";
import { modulNachId, type ModulId } from "@/core/shell/module";
import type { SessionRow } from "@/db/schema";

/** Kanal → Modul (für Icon und Navigationsziel). */
const KANAL_MODUL: Record<string, ModulId> = {
  chat: "chat",
  witz: "witz",
  dokument: "dokumente",
  url: "url",
  wissensbasis: "wissensbasis",
};

export function VerlaufsListe() {
  const verlaeufe = useVerlaeufe();
  const umbenennen = useVerlaufUmbenennen();
  const loeschen = useVerlaufLoeschen();
  const navigate = useNavigate();
  const pfad = useRouterState({ select: (s) => s.location.pathname });
  const suchParameter = useRouterState({ select: (s) => s.location.search }) as {
    session?: number;
  };
  const zeigeSidebar = useShellStore((s) => s.zeigeSidebar);

  const [umbenennenVon, setUmbenennenVon] = useState<SessionRow | null>(null);
  const [neuerTitel, setNeuerTitel] = useState("");
  const [loeschenVon, setLoeschenVon] = useState<SessionRow | null>(null);

  /** Route je Kanal – alle Session-Screens lesen ?session aus der Route. */
  function pfadFuer(session: SessionRow): string {
    return modulNachId(KANAL_MODUL[session.kanal] ?? "chat").pfad;
  }

  function oeffnen(session: SessionRow) {
    zeigeSidebar();
    void navigate({ to: pfadFuer(session) as "/chat", search: { session: session.id } });
  }

  const gruppen = gruppiere(verlaeufe.data ?? [], (s) => s.aktualisiertAm, new Date());

  return (
    <>
      {gruppen.length === 0 && (
        <SidebarGroup>
          <SidebarGroupLabel>Verläufe</SidebarGroupLabel>
          <SidebarGroupContent>
            <p className="px-2 py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              Noch keine Verläufe.
            </p>
          </SidebarGroupContent>
        </SidebarGroup>
      )}
      {gruppen.map(({ gruppe, eintraege }) => (
        <SidebarGroup key={gruppe} className="group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>{gruppe}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {eintraege.map((session) => {
                const Icon = MODUL_ICONS[KANAL_MODUL[session.kanal] ?? "chat"];
                const aktiv = pfad === pfadFuer(session) && suchParameter.session === session.id;
                return (
                  <SidebarMenuItem key={session.id}>
                    <ContextMenu>
                      <ContextMenuTrigger asChild>
                        <SidebarMenuButton
                          isActive={aktiv}
                          tooltip={session.titel}
                          onClick={() => oeffnen(session)}
                        >
                          <Icon />
                          <span className="truncate">{session.titel}</span>
                        </SidebarMenuButton>
                      </ContextMenuTrigger>
                      <ContextMenuContent>
                        <ContextMenuItem
                          onSelect={() => {
                            setNeuerTitel(session.titel);
                            setUmbenennenVon(session);
                          }}
                        >
                          Umbenennen…
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem
                          onSelect={() =>
                            void sessionExportieren(session.id, "json").catch(() =>
                              toast.error("Export fehlgeschlagen."),
                            )
                          }
                        >
                          Exportieren als JSON…
                        </ContextMenuItem>
                        <ContextMenuItem
                          onSelect={() =>
                            void sessionExportieren(session.id, "csv").catch(() =>
                              toast.error("Export fehlgeschlagen."),
                            )
                          }
                        >
                          Exportieren als CSV…
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem
                          variant="destructive"
                          onSelect={() => setLoeschenVon(session)}
                        >
                          Löschen…
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}

      <Dialog
        open={umbenennenVon !== null}
        onOpenChange={(offen) => !offen && setUmbenennenVon(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verlauf umbenennen</DialogTitle>
          </DialogHeader>
          <Input
            value={neuerTitel}
            onChange={(e) => setNeuerTitel(e.target.value)}
            aria-label="Neuer Titel"
            autoFocus
            className="select-text"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return; // IME
              if (e.key === "Enter" && neuerTitel.trim() && umbenennenVon) {
                umbenennen.mutate({ id: umbenennenVon.id, titel: neuerTitel });
                setUmbenennenVon(null);
              }
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setUmbenennenVon(null)}>
              Abbrechen
            </Button>
            <Button
              disabled={!neuerTitel.trim()}
              onClick={() => {
                if (umbenennenVon) umbenennen.mutate({ id: umbenennenVon.id, titel: neuerTitel });
                setUmbenennenVon(null);
              }}
            >
              Speichern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={loeschenVon !== null}
        onOpenChange={(offen) => !offen && setLoeschenVon(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Verlauf löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              „{loeschenVon?.titel}" wird mit allen Nachrichten endgültig gelöscht.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!loeschenVon) return;
                const zielPfad = pfadFuer(loeschenVon);
                const warAktiv = pfad === zielPfad && suchParameter.session === loeschenVon.id;
                loeschen.mutate(loeschenVon.id);
                setLoeschenVon(null);
                // Sonst bliebe ?session=<gelöscht> stehen und der nächste Send liefe ins Leere
                if (warAktiv) void navigate({ to: zielPfad as "/chat", search: {} });
              }}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
