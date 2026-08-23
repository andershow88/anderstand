//! SQLite-Zugriff als dünne native Schicht (rusqlite, WAL). Schema und Migrationen stammen aus
//! Drizzle (`src/db/schema.ts` → `src-tauri/migrations/`); das Webview spricht über den Command
//! `db_query` (Drizzle sqlite-proxy) mit der Datenbank.

use std::fmt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use rusqlite::ffi::sqlite3_auto_extension;
use rusqlite::types::{Value as SqlWert, ValueRef};
use rusqlite::{params_from_iter, Connection, Row};
use serde::Serialize;
use serde_json::Value as Json;
use sqlite_vec::sqlite3_vec_init;

/// Dateiname; Debug-Builds nutzen eine eigene Datei, damit Entwicklung die echten Daten nicht berührt.
pub const DATEINAME: &str = if cfg!(debug_assertions) {
    "anderstand-dev.db"
} else {
    "anderstand.db"
};

/// Verwalteter Tauri-State: eine Verbindung, serialisiert über einen Mutex.
pub struct Db(pub Mutex<Connection>);

#[derive(Debug)]
pub enum DbFehler {
    Sqlite(rusqlite::Error),
    Io(std::io::Error),
    Parameter(String),
    Methode(String),
}

impl fmt::Display for DbFehler {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            DbFehler::Sqlite(e) => write!(f, "Datenbankfehler: {e}"),
            DbFehler::Io(e) => write!(f, "Dateifehler: {e}"),
            DbFehler::Parameter(s) => write!(f, "Nicht unterstützter Parameter: {s}"),
            DbFehler::Methode(s) => write!(f, "Unbekannte Abfragemethode: {s}"),
        }
    }
}

impl std::error::Error for DbFehler {}

impl From<rusqlite::Error> for DbFehler {
    fn from(e: rusqlite::Error) -> Self {
        DbFehler::Sqlite(e)
    }
}

impl From<std::io::Error> for DbFehler {
    fn from(e: std::io::Error) -> Self {
        DbFehler::Io(e)
    }
}

/// Pfad der Datenbankdatei im Datenordner (`~/Library/Application Support/Anderstand/`).
pub fn datenbank_pfad(datenordner: &Path) -> PathBuf {
    datenordner.join(DATEINAME)
}

/// Registriert sqlite-vec (vec_distance_cosine u. a.) für alle künftigen Verbindungen.
// sqlite3_auto_extension verlangt einen rohen C-Funktionszeiger; sqlite3_vec_init ist
// die offizielle Init-Funktion der statisch gelinkten Erweiterung (idempotent).
#[allow(unsafe_code)]
pub fn registriere_vec_erweiterung() {
    type InitFn = unsafe extern "C" fn(
        *mut rusqlite::ffi::sqlite3,
        *mut *mut std::os::raw::c_char,
        *const rusqlite::ffi::sqlite3_api_routines,
    ) -> std::os::raw::c_int;
    unsafe {
        sqlite3_auto_extension(Some(std::mem::transmute::<*const (), InitFn>(
            sqlite3_vec_init as *const (),
        )));
    }
}

/// Öffnet (und erzeugt bei Bedarf) die Datenbank samt Ordner und setzt die Pragmas.
pub fn oeffnen(pfad: &Path) -> Result<Connection, DbFehler> {
    if let Some(eltern) = pfad.parent() {
        std::fs::create_dir_all(eltern)?;
    }
    let conn = Connection::open(pfad)?;
    einrichten(&conn)?;
    Ok(conn)
}

/// Pragmas für eine lokale Desktop-Datenbank: WAL, moderates Sync, Fremdschlüssel, Wartezeit bei Sperren.
pub fn einrichten(conn: &Connection) -> Result<(), DbFehler> {
    // journal_mode liefert eine Zeile zurück, deshalb query_row statt pragma_update.
    // Datei-Datenbanken müssen WAL melden; In-Memory bleibt „memory" (Tests).
    let modus: String = conn.query_row("PRAGMA journal_mode = WAL", [], |r| r.get(0))?;
    if !matches!(modus.as_str(), "wal" | "memory") {
        return Err(DbFehler::Methode(format!(
            "WAL-Modus nicht aktiv (journal_mode={modus})"
        )));
    }
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.pragma_update(None, "foreign_keys", true)?;
    conn.busy_timeout(Duration::from_secs(5))?;
    Ok(())
}

/// Antwort für den Drizzle-Proxy: `rows` ist je nach Methode eine Zeilenliste (all/values),
/// eine einzelne Zeile oder null (get) bzw. leer (run).
#[derive(Debug, Serialize)]
pub struct DbAntwort {
    pub rows: Json,
    pub changes: usize,
    pub last_insert_rowid: i64,
}

/// Führt eine Abfrage nach dem Drizzle-sqlite-proxy-Protokoll aus.
pub fn ausfuehren(
    conn: &Connection,
    sql: &str,
    params: &[Json],
    methode: &str,
) -> Result<DbAntwort, DbFehler> {
    // Transaktionssteuerung läuft nicht über den Proxy: Der Mutex serialisiert nur einzelne
    // Statements – nebenläufige BEGIN/COMMIT würden sich vermischen. Mehr-Statement-Abläufe
    // gehören als eigene Rust-Commands in die native Schicht (siehe ADR 0004).
    let anfang = sql.trim_start().to_ascii_uppercase();
    if ["BEGIN", "COMMIT", "ROLLBACK", "SAVEPOINT", "RELEASE"]
        .iter()
        .any(|s| anfang.starts_with(s))
    {
        return Err(DbFehler::Methode(
            "Transaktionen laufen in der nativen Schicht, nicht über db_query.".to_string(),
        ));
    }
    let werte = params
        .iter()
        .map(json_zu_sql)
        .collect::<Result<Vec<_>, _>>()?;
    let mut stmt = conn.prepare(sql)?;
    let spalten = stmt.column_count();

    match methode {
        "run" => {
            let changes = stmt.execute(params_from_iter(werte))?;
            Ok(DbAntwort {
                rows: Json::Array(Vec::new()),
                changes,
                last_insert_rowid: conn.last_insert_rowid(),
            })
        }
        "all" | "values" => {
            let zeilen = stmt
                .query_map(params_from_iter(werte), |zeile| {
                    zeile_zu_json(zeile, spalten)
                })?
                .collect::<Result<Vec<_>, _>>()?;
            Ok(DbAntwort {
                rows: Json::Array(zeilen),
                changes: 0,
                last_insert_rowid: 0,
            })
        }
        "get" => {
            let mut zeilen = stmt.query(params_from_iter(werte))?;
            let erste = match zeilen.next()? {
                Some(zeile) => zeile_zu_json(zeile, spalten)?,
                None => Json::Null,
            };
            Ok(DbAntwort {
                rows: erste,
                changes: 0,
                last_insert_rowid: 0,
            })
        }
        andere => Err(DbFehler::Methode(andere.to_string())),
    }
}

fn json_zu_sql(wert: &Json) -> Result<SqlWert, DbFehler> {
    match wert {
        Json::Null => Ok(SqlWert::Null),
        Json::Bool(b) => Ok(SqlWert::Integer(i64::from(*b))),
        Json::Number(n) => {
            if let Some(i) = n.as_i64() {
                Ok(SqlWert::Integer(i))
            } else if let Some(f) = n.as_f64() {
                Ok(SqlWert::Real(f))
            } else {
                Err(DbFehler::Parameter(n.to_string()))
            }
        }
        Json::String(s) => Ok(SqlWert::Text(s.clone())),
        Json::Array(_) | Json::Object(_) => Err(DbFehler::Parameter(wert.to_string())),
    }
}

fn zeile_zu_json(zeile: &Row<'_>, spalten: usize) -> rusqlite::Result<Json> {
    let mut werte = Vec::with_capacity(spalten);
    for i in 0..spalten {
        werte.push(match zeile.get_ref(i)? {
            ValueRef::Null => Json::Null,
            ValueRef::Integer(i) => Json::from(i),
            ValueRef::Real(f) => serde_json::Number::from_f64(f).map_or(Json::Null, Json::Number),
            ValueRef::Text(t) => Json::String(String::from_utf8_lossy(t).into_owned()),
            ValueRef::Blob(b) => Json::Array(b.iter().map(|byte| Json::from(*byte)).collect()),
        });
    }
    Ok(Json::Array(werte))
}

/// Tauri-Command für den Drizzle-Proxy im Webview.
/// `async`: läuft auf einem Worker-Thread, damit Datei-I/O (bis 5 s busy_timeout)
/// nie den macOS-Main-Thread und damit die UI blockiert.
#[tauri::command(async)]
pub async fn db_query(
    app: tauri::AppHandle,
    sql: String,
    params: Vec<Json>,
    method: String,
) -> Result<DbAntwort, String> {
    use tauri::Manager;
    // Lock + Abfrage auf dem Blocking-Pool: hält ein Backup den Mutex, blockiert das
    // keinen Tokio-Worker (sonst stauen sich alle Commands hinter einem VACUUM)
    tauri::async_runtime::spawn_blocking(move || {
        let db = app.state::<Db>();
        let conn =
            db.0.lock()
                .map_err(|_| "Datenbankverbindung ist nicht verfügbar".to_string())?;
        ausfuehren(&conn, &sql, &params, &method).map_err(|e| e.to_string())
    })
    .await
    .map_err(|_| "Datenbankabfrage abgebrochen".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn speicher_db() -> Connection {
        registriere_vec_erweiterung();
        let conn = Connection::open_in_memory().expect("In-Memory-DB");
        einrichten(&conn).expect("Pragmas");
        conn
    }

    #[test]
    fn run_all_get_folgen_dem_proxy_protokoll() {
        let conn = speicher_db();
        conn.execute_batch(
            "CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT, wert REAL, aktiv INTEGER)",
        )
        .unwrap();

        let run = ausfuehren(
            &conn,
            "INSERT INTO t (name, wert, aktiv) VALUES (?1, ?2, ?3)",
            &[Json::from("a"), Json::from(1.5), Json::Bool(true)],
            "run",
        )
        .unwrap();
        assert_eq!(run.changes, 1);
        assert_eq!(run.last_insert_rowid, 1);
        assert_eq!(run.rows, Json::Array(vec![]));

        let alle = ausfuehren(&conn, "SELECT id, name, wert, aktiv FROM t", &[], "all").unwrap();
        assert_eq!(
            alle.rows,
            serde_json::json!([[1, "a", 1.5, 1]]),
            "Zeilen als Arrays in Spaltenreihenfolge"
        );

        let eine = ausfuehren(
            &conn,
            "SELECT name FROM t WHERE id = ?1",
            &[Json::from(1)],
            "get",
        )
        .unwrap();
        assert_eq!(eine.rows, serde_json::json!(["a"]));

        let keine = ausfuehren(
            &conn,
            "SELECT name FROM t WHERE id = ?1",
            &[Json::from(99)],
            "get",
        )
        .unwrap();
        assert_eq!(keine.rows, Json::Null, "get ohne Treffer liefert null");
    }

    #[test]
    fn unbekannte_methode_und_parameter_werden_abgewiesen() {
        let conn = speicher_db();
        assert!(matches!(
            ausfuehren(&conn, "SELECT 1", &[], "batch"),
            Err(DbFehler::Methode(_))
        ));
        assert!(matches!(
            ausfuehren(&conn, "SELECT ?1", &[serde_json::json!({ "a": 1 })], "get"),
            Err(DbFehler::Parameter(_))
        ));
    }

    #[test]
    fn pragmas_sind_gesetzt() {
        let conn = speicher_db();
        let fk: i64 = conn
            .query_row("PRAGMA foreign_keys", [], |r| r.get(0))
            .unwrap();
        assert_eq!(fk, 1);
    }

    #[test]
    fn datei_datenbank_laeuft_im_wal_modus() {
        let ordner = std::env::temp_dir().join("anderstand-wal-test");
        let pfad = ordner.join("test.db");
        let _ = std::fs::remove_dir_all(&ordner);
        let conn = oeffnen(&pfad).unwrap();
        let modus: String = conn
            .query_row("PRAGMA journal_mode", [], |r| r.get(0))
            .unwrap();
        assert_eq!(modus, "wal");
        drop(conn);
        let _ = std::fs::remove_dir_all(&ordner);
    }

    #[test]
    fn transaktionssteuerung_wird_abgewiesen() {
        let conn = speicher_db();
        for sql in [
            "BEGIN",
            "begin transaction",
            "COMMIT",
            "ROLLBACK",
            "SAVEPOINT s1",
        ] {
            assert!(
                matches!(
                    ausfuehren(&conn, sql, &[], "run"),
                    Err(DbFehler::Methode(_))
                ),
                "sollte abgewiesen werden: {sql}"
            );
        }
    }

    #[test]
    fn sqlite_vec_ist_verfuegbar() {
        let conn = speicher_db();
        let distanz: f64 = conn
            .query_row("SELECT vec_distance_cosine('[1, 0]', '[0, 1]')", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert!(
            (distanz - 1.0).abs() < 1e-6,
            "Kosinusdistanz orthogonaler Vektoren = 1"
        );
    }

    #[test]
    fn dateiname_liegt_im_datenordner() {
        let pfad = datenbank_pfad(Path::new("/tmp/Anderstand"));
        assert_eq!(pfad.parent().unwrap(), Path::new("/tmp/Anderstand"));
        assert!(pfad.to_string_lossy().ends_with(".db"));
    }
}
