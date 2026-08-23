import { isTauri } from "@tauri-apps/api/core";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { appSettings } from "@/app/datenbank";
import {
  localStorageThemeSpeicher,
  settingsThemeSpeicher,
  type ThemeSpeicher,
} from "@/app/theme-speicher";
import { DEFAULT_THEME_CHOICE, resolveTheme, type ThemeChoice } from "@/core/theme/theme";
import { applyResolvedTheme, getSystemPrefersDark } from "@/lib/theme-dom";
import "./index.css";

/** In Tauri liegt die Auswahl in der settings-Tabelle, im Browser (Vorschau) im localStorage. */
async function themeStartzustand(): Promise<{ speicher: ThemeSpeicher; wahl: ThemeChoice }> {
  if (isTauri()) {
    const speicher = settingsThemeSpeicher(appSettings());
    try {
      return { speicher, wahl: await speicher.laden() };
    } catch (error) {
      console.warn("Einstellungen konnten nicht gelesen werden – Standard-Theme:", error);
      return { speicher, wahl: DEFAULT_THEME_CHOICE };
    }
  }
  const speicher = localStorageThemeSpeicher();
  return { speicher, wahl: await speicher.laden() };
}

// Dev-Werkzeug (0.6): chat()-Streaming in der Konsole – nur im Entwicklungsmodus geladen.
if (import.meta.env.DEV && isTauri()) {
  void import("@/app/dev-chat-test").then((m) => m.installDevChatTest());
}

// Theme vor dem ersten Rendern setzen, damit kein falsches Schema aufblitzt.
const { speicher, wahl } = await themeStartzustand();
applyResolvedTheme(resolveTheme(wahl, getSystemPrefersDark()));

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App anfangsTheme={wahl} themeSpeicher={speicher} />
  </React.StrictMode>,
);
