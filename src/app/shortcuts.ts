// Tastaturkürzel im Webview – nur als Ersatz, wenn keine native Menüleiste existiert
// (Browser-Vorschau). In Tauri löst die Menüleiste ⌘N/⌘K/⌘B/⌘, aus.
import { isTauri } from "@tauri-apps/api/core";
import type { MenuAktionen } from "./menu";

export function installShortcuts(aktionen: MenuAktionen): () => void {
  if (isTauri()) return () => {};
  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const taste = event.key.toLowerCase();
    if (taste === "k") aktionen.befehle();
    else if (taste === "n") aktionen.neuerChat();
    else if (taste === ",") aktionen.einstellungen();
    else return;
    event.preventDefault();
  };
  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
