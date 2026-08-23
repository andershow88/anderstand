// Protokoll zwischen Drizzle (sqlite-proxy) und der Datenbank – in der App über den Tauri-Command
// `db_query`, in Tests über node:sqlite. Zeilen kommen als Arrays in Spaltenreihenfolge.
export type SqlMethode = "run" | "all" | "values" | "get";

export interface SqlAntwort {
  /** all/values: Zeilen-Arrays; get: eine Zeile oder null; run: leer. */
  rows: unknown;
}

export type SqlProxy = (sql: string, params: unknown[], method: SqlMethode) => Promise<SqlAntwort>;
