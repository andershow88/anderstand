// Test-Helfer: echte SQLite-Datenbank im Speicher (node:sqlite) mit denselben Migrationen,
// die Rust beim Start einspielt – so werden Schema und Repositories gegen das reale SQL geprüft.
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { SqlProxy } from "../proxy";

const MIGRATIONS_DIR = new URL("../../../src-tauri/migrations/", import.meta.url);
const TRENNER = "--> statement-breakpoint";

interface Journal {
  entries: { tag: string }[];
}

/** Wendet alle Migrationen in Journal-Reihenfolge an (wie src-tauri/src/migrationen.rs). */
export function migrationenAnwenden(db: DatabaseSync): string[] {
  const journal = JSON.parse(
    readFileSync(new URL("meta/_journal.json", MIGRATIONS_DIR), "utf8"),
  ) as Journal;
  const tags = journal.entries.map((e) => e.tag);
  for (const tag of tags) {
    const sql = readFileSync(new URL(`${tag}.sql`, MIGRATIONS_DIR), "utf8");
    for (const anweisung of sql.split(TRENNER)) {
      if (anweisung.trim()) db.exec(anweisung);
    }
  }
  return tags;
}

function parameter(params: unknown[]): SQLInputValue[] {
  return params.map((p) => {
    if (typeof p === "boolean") return p ? 1 : 0;
    if (p === undefined) return null;
    return p as SQLInputValue;
  });
}

/** Proxy nach dem Drizzle-Protokoll über node:sqlite (Zeilen als Arrays). */
export function nodeSqliteProxy(db: DatabaseSync): SqlProxy {
  return async (sql, params, method) => {
    const stmt = db.prepare(sql);
    const werte = parameter(params);
    if (method === "run") {
      stmt.run(...werte);
      return { rows: [] };
    }
    stmt.setReturnArrays(true);
    if (method === "get") {
      return { rows: (stmt.get(...werte) as unknown) ?? null };
    }
    return { rows: stmt.all(...werte) as unknown };
  };
}

/** Nachbau von sqlite-vec' vec_distance_cosine für Tests: JSON-Text-Vektoren wie in der App. */
export function vecFunktionenRegistrieren(db: DatabaseSync): void {
  db.function("vec_distance_cosine", (a, b) => {
    const va = JSON.parse(String(a)) as number[];
    const vb = JSON.parse(String(b)) as number[];
    if (va.length !== vb.length) throw new Error("Dimensionen passen nicht zusammen");
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < va.length; i++) {
      dot += va[i] * vb[i];
      na += va[i] * va[i];
      nb += vb[i] * vb[i];
    }
    return 1 - dot / (Math.sqrt(na) * Math.sqrt(nb));
  });
}

/** Frische, migrierte Datenbank samt Proxy für Tests. */
export function testDatenbank(): { db: DatabaseSync; proxy: SqlProxy } {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  vecFunktionenRegistrieren(db);
  migrationenAnwenden(db);
  return { db, proxy: nodeSqliteProxy(db) };
}
