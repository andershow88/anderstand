// App-weite Datenbank-Instanz (Drizzle über den Tauri-Command) und Repositories.
import { createDb, type AppDb } from "@/db/client";
import { SettingsRepository } from "@/db/repositories/settings";
import { tauriProxy } from "@/db/tauri-proxy";

let db: AppDb | undefined;
let settingsRepo: SettingsRepository | undefined;

export function appDatenbank(): AppDb {
  db ??= createDb(tauriProxy);
  return db;
}

export function appSettings(): SettingsRepository {
  settingsRepo ??= new SettingsRepository(appDatenbank());
  return settingsRepo;
}
