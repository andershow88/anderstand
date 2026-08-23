/// <reference types="vitest/config" />
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  // Import-Alias „@/…" → src/ (Konvention von shadcn/ui, siehe components.json)
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },

  // Vite-Optionen für die Tauri-Entwicklung (greifen bei `tauri dev` / `tauri build`)
  //
  // 1. Rust-Fehler nicht durch Bildschirm-Löschen verdecken
  clearScreen: false,
  // 2. Tauri erwartet einen festen Port – abbrechen, wenn er belegt ist
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. `src-tauri` nicht beobachten (Rust-Builds lösen sonst Reloads aus)
      ignored: ["**/src-tauri/**"],
    },
  },

  // Vitest: Fachlogik in src/core und tests/ gegen Fakes – keine echten API-Aufrufe
  test: {
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
