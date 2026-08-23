// UI-Zustand der App-Shell (Zustand). Navigation übernimmt der Router; hier liegt nur,
// was Komponenten, Menüleiste und Befehlspalette gemeinsam brauchen.
import { create } from "zustand";
import { STANDARD_ZIEL, type ZielId } from "@/core/shell/module";

export interface ShellZustand {
  /** Sidebar überhaupt eingeblendet? Start-Screen beginnt ohne (docs/03 §2). */
  sidebarSichtbar: boolean;
  /** Sidebar ausgeklappt (true) oder auf Icon-Breite (false). */
  sidebarOffen: boolean;
  paletteOffen: boolean;
  ziel: ZielId;
  /** Text der Start-Eingabekarte, der ins Zielmodul mitgenommen wird. */
  entwurf: string;
  /** Wissensbasis-Verlauf, der beim nächsten Öffnen des Screens fortgesetzt werden soll. */
  wissensbasisSession: number | null;
}

export interface ShellAktionen {
  /** Erste Aktion auf dem Start-Screen: Sidebar gleitet ein, Entwurf wird übernommen. */
  ersteAktion: (ziel: ZielId, entwurf: string) => void;
  /** Zur Sidebar navigiert (Palette/Sidebar selbst): Sidebar bleibt/ wird sichtbar. */
  zeigeSidebar: () => void;
  /** ⌘N: zurück zum ruhigen Start-Screen ohne Sidebar. */
  neuerChat: () => void;
  setSidebarOffen: (offen: boolean) => void;
  toggleSidebar: () => void;
  setPaletteOffen: (offen: boolean) => void;
  setZiel: (ziel: ZielId) => void;
  setEntwurf: (entwurf: string) => void;
  setWissensbasisSession: (id: number | null) => void;
}

export const SHELL_ANFANGSZUSTAND: ShellZustand = {
  sidebarSichtbar: false,
  sidebarOffen: true,
  paletteOffen: false,
  ziel: STANDARD_ZIEL,
  entwurf: "",
  wissensbasisSession: null,
};

export const useShellStore = create<ShellZustand & ShellAktionen>()((set) => ({
  ...SHELL_ANFANGSZUSTAND,
  ersteAktion: (ziel, entwurf) =>
    set({ ziel, entwurf, sidebarSichtbar: true, sidebarOffen: true, paletteOffen: false }),
  zeigeSidebar: () =>
    set((s) => ({
      sidebarSichtbar: true,
      // Beim Einblenden ausgeklappt starten; eine bewusst eingeklappte sichtbare Sidebar bleibt so.
      sidebarOffen: s.sidebarSichtbar ? s.sidebarOffen : true,
      paletteOffen: false,
    })),
  neuerChat: () =>
    set({ sidebarSichtbar: false, paletteOffen: false, entwurf: "", ziel: STANDARD_ZIEL }),
  setSidebarOffen: (sidebarOffen) => set({ sidebarOffen }),
  toggleSidebar: () =>
    set((s) =>
      s.sidebarSichtbar
        ? { sidebarOffen: !s.sidebarOffen }
        : { sidebarSichtbar: true, sidebarOffen: true },
    ),
  setPaletteOffen: (paletteOffen) => set({ paletteOffen }),
  setZiel: (ziel) => set({ ziel }),
  setEntwurf: (entwurf) => set({ entwurf }),
  setWissensbasisSession: (wissensbasisSession) => set({ wissensbasisSession }),
}));
