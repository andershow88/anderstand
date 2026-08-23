import { drizzle } from "drizzle-orm/sqlite-proxy";
import type { SqlProxy } from "./proxy";
import * as schema from "./schema";

/** Typisierter Drizzle-Client über einen beliebigen Proxy (Tauri-Command oder Test-Datenbank). */
export function createDb(proxy: SqlProxy) {
  return drizzle(
    async (sql, params, method) => {
      const antwort = await proxy(sql, params, method);
      return { rows: antwort.rows as unknown[] };
    },
    { schema },
  );
}

export type AppDb = ReturnType<typeof createDb>;
