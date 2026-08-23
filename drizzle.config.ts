import { defineConfig } from "drizzle-kit";

// Nur Schema → SQL-Migrationen (kein DB-Zugriff); eingespielt werden sie in Rust (src-tauri/src/db).
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./src-tauri/migrations",
  breakpoints: true,
  strict: true,
});
