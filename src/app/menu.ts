// Native macOS-Menüleiste (docs/03 §1) über die Tauri-Menü-API; Aktionen rufen in die Shell zurück.
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";

export interface MenuAktionen {
  neuerChat: () => void;
  einstellungen: () => void;
  befehle: () => void;
  seitenleiste: () => void;
}

let installation: Promise<void> | null = null;

/** Baut die Menüleiste genau einmal (StrictMode-fest); außerhalb von Tauri ein No-op. */
export function installAppMenu(aktionen: MenuAktionen): Promise<void> {
  if (!isTauri()) return Promise.resolve();
  installation ??= baueMenu(aktionen);
  return installation;
}

async function baueMenu(a: MenuAktionen): Promise<void> {
  const vordefiniert = (
    item:
      | "Separator"
      | "Services"
      | "Hide"
      | "HideOthers"
      | "ShowAll"
      | "Quit"
      | "CloseWindow"
      | "Undo"
      | "Redo"
      | "Cut"
      | "Copy"
      | "Paste"
      | "SelectAll"
      | "Fullscreen"
      | "Minimize"
      | "Maximize"
      | "BringAllToFront",
  ) => PredefinedMenuItem.new({ item });

  const version = await getVersion().catch(() => undefined);

  const appMenu = await Submenu.new({
    text: "Anderstand",
    items: [
      await PredefinedMenuItem.new({
        item: {
          About: {
            name: "Anderstand",
            version,
            copyright: "© 2026 Anderson Büttenbender",
          },
        },
      }),
      await vordefiniert("Separator"),
      await MenuItem.new({
        id: "einstellungen",
        text: "Einstellungen…",
        accelerator: "CmdOrCtrl+,",
        action: () => a.einstellungen(),
      }),
      await vordefiniert("Separator"),
      await vordefiniert("Services"),
      await vordefiniert("Separator"),
      await vordefiniert("Hide"),
      await vordefiniert("HideOthers"),
      await vordefiniert("ShowAll"),
      await vordefiniert("Separator"),
      await vordefiniert("Quit"),
    ],
  });

  const datei = await Submenu.new({
    text: "Datei",
    items: [
      await MenuItem.new({
        id: "neuer-chat",
        text: "Neuer Chat",
        accelerator: "CmdOrCtrl+N",
        action: () => a.neuerChat(),
      }),
      await vordefiniert("Separator"),
      await vordefiniert("CloseWindow"),
    ],
  });

  const bearbeiten = await Submenu.new({
    text: "Bearbeiten",
    items: [
      await vordefiniert("Undo"),
      await vordefiniert("Redo"),
      await vordefiniert("Separator"),
      await vordefiniert("Cut"),
      await vordefiniert("Copy"),
      await vordefiniert("Paste"),
      await vordefiniert("SelectAll"),
    ],
  });

  const ansicht = await Submenu.new({
    text: "Ansicht",
    items: [
      await MenuItem.new({
        id: "befehle",
        text: "Befehle…",
        accelerator: "CmdOrCtrl+K",
        action: () => a.befehle(),
      }),
      await MenuItem.new({
        id: "seitenleiste",
        text: "Seitenleiste ein-/ausklappen",
        accelerator: "CmdOrCtrl+B",
        action: () => a.seitenleiste(),
      }),
      await vordefiniert("Separator"),
      await vordefiniert("Fullscreen"),
    ],
  });

  const fenster = await Submenu.new({
    text: "Fenster",
    items: [
      await vordefiniert("Minimize"),
      await vordefiniert("Maximize"),
      await vordefiniert("Separator"),
      await vordefiniert("BringAllToFront"),
    ],
  });

  const hilfe = await Submenu.new({
    text: "Hilfe",
    items: [await MenuItem.new({ id: "hilfe", text: "Hilfe folgt mit Phase 7", enabled: false })],
  });

  const menu = await Menu.new({ items: [appMenu, datei, bearbeiten, ansicht, fenster, hilfe] });
  await menu.setAsAppMenu();
}
