import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { PanelLeftIcon, PlusIcon, SettingsIcon } from "lucide-react";
import { MODUL_ICONS } from "@/components/modul-icons";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { useShellStore } from "@/app/shell-store";
import { useVerlaufssuche } from "@/app/verlaeufe";
import { MODULE, modulNachId, type ModulPfad } from "@/core/shell/module";

/** ⌘K-Palette (docs/03 §2): Module, Aktionen, später Verläufe und Prompt-Vorlagen. */
export function CommandPalette() {
  const offen = useShellStore((s) => s.paletteOffen);
  const setPaletteOffen = useShellStore((s) => s.setPaletteOffen);
  const zeigeSidebar = useShellStore((s) => s.zeigeSidebar);
  const neuerChat = useShellStore((s) => s.neuerChat);
  const toggleSidebar = useShellStore((s) => s.toggleSidebar);
  const navigate = useNavigate();
  const [begriff, setBegriff] = useState("");
  const suche = useVerlaufssuche(begriff);

  function zuModul(pfad: ModulPfad) {
    zeigeSidebar();
    setPaletteOffen(false);
    void navigate({ to: pfad });
  }

  return (
    <CommandDialog
      open={offen}
      onOpenChange={setPaletteOffen}
      title="Befehle"
      description="Module öffnen, Aktionen ausführen, Verläufe finden"
    >
      <CommandInput
        placeholder="Suchen oder Befehl eingeben…"
        value={begriff}
        onValueChange={setBegriff}
      />
      <CommandList>
        <CommandEmpty>Nichts gefunden.</CommandEmpty>
        <CommandGroup heading="Aktionen">
          <CommandItem
            onSelect={() => {
              neuerChat();
              void navigate({ to: "/" });
            }}
          >
            <PlusIcon />
            Neuer Chat
            <CommandShortcut>⌘N</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => zuModul(modulNachId("einstellungen").pfad)}>
            <SettingsIcon />
            Einstellungen
            <CommandShortcut>⌘,</CommandShortcut>
          </CommandItem>
          <CommandItem
            onSelect={() => {
              toggleSidebar();
              setPaletteOffen(false);
            }}
          >
            <PanelLeftIcon />
            Seitenleiste ein-/ausklappen
            <CommandShortcut>⌘B</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Module">
          {MODULE.filter((m) => m.gruppe !== "start").map((m) => {
            const Icon = MODUL_ICONS[m.id];
            return (
              <CommandItem
                key={m.id}
                value={`${m.titel} ${m.beschreibung}`}
                onSelect={() => zuModul(m.pfad)}
              >
                <Icon />
                {m.titel}
              </CommandItem>
            );
          })}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Verläufe">
          {(suche.data ?? []).map((treffer) => (
            <CommandItem
              key={treffer.sessionId}
              value={`verlauf-${treffer.sessionId} ${treffer.titel} ${begriff}`}
              onSelect={() => {
                zeigeSidebar();
                setPaletteOffen(false);
                void navigate({ to: "/chat", search: { session: treffer.sessionId } });
              }}
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{treffer.titel}</span>
                <span className="truncate text-xs text-muted-foreground">{treffer.ausschnitt}</span>
              </span>
            </CommandItem>
          ))}
          {begriff.trim().length < 2 && (
            <CommandItem disabled>Mindestens zwei Zeichen für die Verlaufssuche…</CommandItem>
          )}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
