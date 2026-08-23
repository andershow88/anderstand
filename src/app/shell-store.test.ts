import { beforeEach, describe, expect, it } from "vitest";
import { SHELL_ANFANGSZUSTAND, useShellStore } from "./shell-store";

beforeEach(() => {
  useShellStore.setState(SHELL_ANFANGSZUSTAND);
});

describe("Shell-Store", () => {
  it("startet ohne Sidebar, mit Ziel Chat und leerem Entwurf", () => {
    const s = useShellStore.getState();
    expect(s.sidebarSichtbar).toBe(false);
    expect(s.ziel).toBe("chat");
    expect(s.entwurf).toBe("");
    expect(s.paletteOffen).toBe(false);
  });

  it("blendet die Sidebar bei der ersten Aktion ein und übernimmt Ziel + Entwurf", () => {
    useShellStore.getState().setSidebarOffen(false);
    useShellStore.getState().setPaletteOffen(true);
    useShellStore.getState().ersteAktion("url", "https://example.org");
    const s = useShellStore.getState();
    expect(s.sidebarSichtbar).toBe(true);
    expect(s.sidebarOffen).toBe(true);
    expect(s.ziel).toBe("url");
    expect(s.entwurf).toBe("https://example.org");
    expect(s.paletteOffen).toBe(false);
  });

  it("hält eine bewusst eingeklappte sichtbare Sidebar beim erneuten Einblenden eingeklappt", () => {
    useShellStore.getState().ersteAktion("chat", "");
    useShellStore.getState().setSidebarOffen(false);
    useShellStore.getState().zeigeSidebar();
    expect(useShellStore.getState().sidebarOffen).toBe(false);
  });

  it("kehrt mit „Neuer Chat“ zum ruhigen Start zurück", () => {
    useShellStore.getState().ersteAktion("bild", "Ein Leuchtturm");
    useShellStore.getState().setPaletteOffen(true);
    useShellStore.getState().neuerChat();
    const s = useShellStore.getState();
    expect(s.sidebarSichtbar).toBe(false);
    expect(s.paletteOffen).toBe(false);
    expect(s.entwurf).toBe("");
    expect(s.ziel).toBe("chat");
  });

  it("blendet die Sidebar per Umschalter ein, wenn sie unsichtbar ist", () => {
    useShellStore.getState().toggleSidebar();
    const s = useShellStore.getState();
    expect(s.sidebarSichtbar).toBe(true);
    expect(s.sidebarOffen).toBe(true);
  });

  it("klappt die sichtbare Sidebar um und schließt die Palette beim Navigieren", () => {
    useShellStore.getState().ersteAktion("chat", "");
    useShellStore.getState().toggleSidebar();
    expect(useShellStore.getState().sidebarOffen).toBe(false);
    useShellStore.getState().setPaletteOffen(true);
    useShellStore.getState().zeigeSidebar();
    expect(useShellStore.getState().sidebarSichtbar).toBe(true);
    expect(useShellStore.getState().paletteOffen).toBe(false);
  });
});
