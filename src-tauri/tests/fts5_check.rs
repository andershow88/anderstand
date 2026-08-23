// Prüft, ob das gebündelte SQLite FTS5 mitbringt (Voraussetzung für die Suche in 1.1).
use rusqlite::Connection;

#[test]
fn fts5_ist_verfuegbar() {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch("CREATE VIRTUAL TABLE t USING fts5(inhalt)")
        .unwrap();
    conn.execute(
        "INSERT INTO t (inhalt) VALUES ('Bütti findet Volltext')",
        [],
    )
    .unwrap();
    let n: i64 = conn
        .query_row("SELECT COUNT(*) FROM t WHERE t MATCH 'Volltext'", [], |r| {
            r.get(0)
        })
        .unwrap();
    assert_eq!(n, 1);
}
