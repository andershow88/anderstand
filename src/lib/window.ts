// Fensterfunktionen der nativen Schicht (No-ops außerhalb von Tauri).
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

/** Das Fenster startet unsichtbar (tauri.conf.json) und wird nach dem ersten Rendern gezeigt. */
export async function showMainWindow(): Promise<void> {
  if (!isTauri()) return;
  const fenster = getCurrentWindow();
  await fenster.show();
  await fenster.setFocus();
}
