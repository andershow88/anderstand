import { invoke } from "@tauri-apps/api/core";
import type { SqlProxy } from "./proxy";

/** Antwort des Rust-Commands `db_query` (src-tauri/src/db.rs). */
interface DbAntwort {
  rows: unknown;
  changes: number;
  last_insert_rowid: number;
}

/** Leitet Drizzle-Abfragen an die native SQLite-Schicht weiter. */
export const tauriProxy: SqlProxy = async (sql, params, method) => {
  const antwort = await invoke<DbAntwort>("db_query", { sql, params, method });
  return { rows: antwort.rows };
};
