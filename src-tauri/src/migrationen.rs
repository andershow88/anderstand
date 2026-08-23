//! Einspielen der von drizzle-kit erzeugten SQL-Migrationen beim Start – idempotent über die
//! Tabelle `migrationen`. Neue Migrationen: `pnpm db:generate`, dann hier in `MIGRATIONEN` eintragen
//! (der Test `liste_entspricht_journal` erinnert daran).

use rusqlite::Connection;

use crate::db::DbFehler;

pub struct Migration {
    pub name: &'static str,
    pub sql: &'static str,
}

pub const MIGRATIONEN: &[Migration] = &[
    Migration {
        name: "0000_settings",
        sql: include_str!("../migrations/0000_settings.sql"),
    },
    Migration {
        name: "0001_request-log",
        sql: include_str!("../migrations/0001_request-log.sql"),
    },
    Migration {
        name: "0002_chat",
        sql: include_str!("../migrations/0002_chat.sql"),
    },
    Migration {
        name: "0003_chat-fts",
        sql: include_str!("../migrations/0003_chat-fts.sql"),
    },
    Migration {
        name: "0004_models",
        sql: include_str!("../migrations/0004_models.sql"),
    },
    Migration {
        name: "0005_suggestions",
        sql: include_str!("../migrations/0005_suggestions.sql"),
    },
    Migration {
        name: "0006_suggestions-seed",
        sql: include_str!("../migrations/0006_suggestions-seed.sql"),
    },
    Migration {
        name: "0007_prompts",
        sql: include_str!("../migrations/0007_prompts.sql"),
    },
    Migration {
        name: "0008_bilder",
        sql: include_str!("../migrations/0008_bilder.sql"),
    },
    Migration {
        name: "0009_wissensbasis",
        sql: include_str!("../migrations/0009_wissensbasis.sql"),
    },
    Migration {
        name: "0010_chunks-unique",
        sql: include_str!("../migrations/0010_chunks-unique.sql"),
    },
    Migration {
        name: "0011_voice",
        sql: include_str!("../migrations/0011_voice.sql"),
    },
    Migration {
        name: "0012_voice-seed",
        sql: include_str!("../migrations/0012_voice-seed.sql"),
    },
    Migration {
        name: "0013_mail",
        sql: include_str!("../migrations/0013_mail.sql"),
    },
];

/// Trennmarke von drizzle-kit zwischen den Anweisungen einer Migration.
const TRENNER: &str = "--> statement-breakpoint";

/// Spielt alle noch nicht angewandten Migrationen ein; liefert die Anzahl der neu angewandten.
pub fn migrieren(conn: &mut Connection) -> Result<usize, DbFehler> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS migrationen (
            name TEXT PRIMARY KEY,
            angewandt_am TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        )",
    )?;

    let mut angewandt = 0;
    for migration in MIGRATIONEN {
        let vorhanden: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM migrationen WHERE name = ?1)",
            [migration.name],
            |zeile| zeile.get(0),
        )?;
        if vorhanden {
            continue;
        }
        // drizzle-kit-Rebuild-Migrationen beginnen mit `PRAGMA foreign_keys=OFF` – innerhalb
        // einer Transaktion wäre das ein No-op. PRAGMA-Anweisungen laufen deshalb davor/danach.
        let (pragmas, anweisungen): (Vec<&str>, Vec<&str>) = migration
            .sql
            .split(TRENNER)
            .map(str::trim)
            .filter(|a| !a.is_empty())
            .partition(|a| a.to_ascii_uppercase().starts_with("PRAGMA"));
        for pragma in &pragmas {
            conn.execute_batch(pragma)?;
        }
        let tx = conn.transaction()?;
        for anweisung in anweisungen {
            tx.execute_batch(anweisung)?;
        }
        tx.execute(
            "INSERT INTO migrationen (name) VALUES (?1)",
            [migration.name],
        )?;
        tx.commit()?;
        if !pragmas.is_empty() {
            conn.execute_batch("PRAGMA foreign_keys=ON")?;
        }
        angewandt += 1;
    }
    Ok(angewandt)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::einrichten;

    fn speicher_db() -> Connection {
        let conn = Connection::open_in_memory().expect("In-Memory-DB");
        einrichten(&conn).expect("Pragmas");
        conn
    }

    #[test]
    fn migrationen_sind_idempotent() {
        let mut conn = speicher_db();
        assert_eq!(migrieren(&mut conn).unwrap(), MIGRATIONEN.len());
        assert_eq!(
            migrieren(&mut conn).unwrap(),
            0,
            "zweiter Lauf wendet nichts erneut an"
        );
        let anzahl: i64 = conn
            .query_row("SELECT COUNT(*) FROM migrationen", [], |r| r.get(0))
            .unwrap();
        assert_eq!(anzahl as usize, MIGRATIONEN.len());
    }

    #[test]
    fn settings_tabelle_existiert_nach_migration() {
        let mut conn = speicher_db();
        migrieren(&mut conn).unwrap();
        let spalten: Vec<String> = conn
            .prepare("SELECT name FROM pragma_table_info('settings') ORDER BY cid")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(spalten, vec!["key", "value", "updated_at"]);
    }

    #[test]
    fn liste_entspricht_journal() {
        // Das drizzle-kit-Journal ist die Quelle; MIGRATIONEN muss es 1:1 in Reihenfolge abbilden.
        let journal: serde_json::Value =
            serde_json::from_str(include_str!("../migrations/meta/_journal.json")).unwrap();
        let tags: Vec<&str> = journal["entries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|e| e["tag"].as_str().unwrap())
            .collect();
        let namen: Vec<&str> = MIGRATIONEN.iter().map(|m| m.name).collect();
        assert_eq!(
            namen, tags,
            "MIGRATIONEN in src-tauri/src/migrationen.rs nachziehen"
        );
    }
}
