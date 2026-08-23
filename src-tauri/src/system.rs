//! System-Werkzeuge (7.2): Backup/Restore der Datenbank, Aufräumen verwaister Dateien,
//! Update-Prüfung gegen GitHub Releases.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::Manager;
use tauri_plugin_http::reqwest;

fn datenordner(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app
        .path()
        .data_dir()
        .map_err(|_| "Datenordner nicht verfügbar.".to_string())?
        .join(crate::DATENORDNER))
}

/// Konsistentes Backup der SQLite-Datenbank per VACUUM INTO (funktioniert auch im WAL-Modus).
/// Läuft auf einem Blocking-Thread, damit die UI währenddessen nicht einfriert.
#[tauri::command(async)]
pub async fn backup_erstellen(app: tauri::AppHandle, ziel_pfad: String) -> Result<(), String> {
    let ziel = Path::new(&ziel_pfad);
    if !ziel.is_absolute() || ziel.extension().and_then(|e| e.to_str()) != Some("db") {
        return Err("Bitte einen Zielpfad mit der Endung .db wählen.".to_string());
    }
    if ziel.exists() {
        return Err(
            "Die Zieldatei existiert bereits – bitte einen neuen Namen wählen.".to_string(),
        );
    }
    tauri::async_runtime::spawn_blocking(move || {
        let db = app.state::<crate::db::Db>();
        let conn =
            db.0.lock()
                .map_err(|_| "Datenbank blockiert.".to_string())?;
        conn.execute("VACUUM INTO ?1", [&ziel_pfad])
            .map_err(|f| format!("Backup fehlgeschlagen: {f}"))?;
        Ok(())
    })
    .await
    .map_err(|_| "Backup abgebrochen.".to_string())?
}

/// Prüft eine Backup-Datei isoliert: SQLite-Integrität, Anderstand-Schema (Tabelle
/// `migrationen`) und dass keine unbekannte (= neuere) Migration enthalten ist.
pub fn pruefe_backup(pfad: &Path) -> Result<(), String> {
    use rusqlite::OpenFlags;
    let conn = rusqlite::Connection::open_with_flags(
        pfad,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(|_| "Die Backup-Datei lässt sich nicht als SQLite-Datenbank öffnen.".to_string())?;
    let integritaet: String = conn
        .query_row("PRAGMA integrity_check", [], |z| z.get(0))
        .map_err(|_| {
            "Die Backup-Datei ist beschädigt (Integritätsprüfung fehlgeschlagen).".to_string()
        })?;
    if integritaet != "ok" {
        return Err(
            "Die Backup-Datei ist beschädigt (Integritätsprüfung fehlgeschlagen).".to_string(),
        );
    }
    let hat_migrationen: bool = conn
        .query_row(
            "SELECT COUNT(*) > 0 FROM sqlite_master WHERE type = 'table' AND name = 'migrationen'",
            [],
            |z| z.get(0),
        )
        .unwrap_or(false);
    if !hat_migrationen {
        return Err("Das ist kein Anderstand-Backup (Migrationstabelle fehlt).".to_string());
    }
    let bekannt: std::collections::HashSet<&str> = crate::migrationen::MIGRATIONEN
        .iter()
        .map(|m| m.name)
        .collect();
    let mut stmt = conn
        .prepare("SELECT name FROM migrationen")
        .map_err(|_| "Migrationstabelle nicht lesbar.".to_string())?;
    let namen = stmt
        .query_map([], |z| z.get::<_, String>(0))
        .map_err(|_| "Migrationstabelle nicht lesbar.".to_string())?;
    for name in namen.flatten() {
        if !bekannt.contains(name.as_str()) {
            return Err(format!(
                "Das Backup stammt aus einer neueren Anderstand-Version (Migration „{name}“) – bitte zuerst die App aktualisieren."
            ));
        }
    }
    Ok(())
}

/// Prüft die Backup-Datei, legt sie als Restore-Kandidat ab und startet die App neu;
/// beim nächsten Start tauscht `restore_anwenden` die Datenbank VOR dem Öffnen.
#[tauri::command(async)]
pub async fn restore_einspielen(app: tauri::AppHandle, quell_pfad: String) -> Result<(), String> {
    let ordner = datenordner(&app)?;
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let quelle = Path::new(&quell_pfad);
        let mut kopf = [0u8; 16];
        {
            use std::io::Read;
            let mut datei = std::fs::File::open(quelle)
                .map_err(|_| "Die Backup-Datei ist nicht lesbar.".to_string())?;
            datei
                .read_exact(&mut kopf)
                .map_err(|_| "Die Backup-Datei ist nicht lesbar.".to_string())?;
        }
        if &kopf != b"SQLite format 3\0" {
            return Err("Das ist keine SQLite-Datenbank (kein Anderstand-Backup).".to_string());
        }
        pruefe_backup(quelle)?;
        std::fs::create_dir_all(&ordner).map_err(|f| format!("Datenordner nicht anlegbar: {f}"))?;
        // Kandidat per VACUUM INTO statt Byte-Kopie: nimmt eine evtl. WAL der Quelle mit
        // und liefert eine eigenständige, konsistente Datei
        let kandidat = ordner.join(RESTORE_KANDIDAT);
        let _ = std::fs::remove_file(&kandidat);
        {
            use rusqlite::OpenFlags;
            let conn = rusqlite::Connection::open_with_flags(
                quelle,
                OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
            )
            .map_err(|_| "Die Backup-Datei lässt sich nicht öffnen.".to_string())?;
            conn.execute("VACUUM INTO ?1", [kandidat.display().to_string()])
                .map_err(|f| format!("Restore-Datei nicht erzeugbar: {f}"))?;
        }
        pruefe_backup(&kandidat).inspect_err(|_| {
            let _ = std::fs::remove_file(&kandidat);
        })?;
        Ok(())
    })
    .await
    .map_err(|_| "Restore abgebrochen.".to_string())??;
    app.restart();
}

const RESTORE_KANDIDAT: &str = "anderstand-restore.db";
const ROLLBACK_KOPIE: &str = "anderstand-vor-restore.db";
const RESTORE_STATUS: &str = "anderstand-restore.status";

/// Ergebnis des Restores für die UI festhalten (wird beim nächsten Start gelesen und gelöscht).
pub fn restore_status_schreiben(ordner: &Path, text: &str) {
    let _ = std::fs::write(ordner.join(RESTORE_STATUS), text);
}

/// Liest und löscht die Restore-Meldung des letzten Starts (Toast in der UI).
#[tauri::command]
pub fn restore_status_lesen(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let pfad = datenordner(&app)?.join(RESTORE_STATUS);
    let Ok(text) = std::fs::read_to_string(&pfad) else {
        return Ok(None);
    };
    let _ = std::fs::remove_file(&pfad);
    Ok(Some(text))
}

/// Alle Änderungen der WAL in die Hauptdatei schreiben – der Prozess-Neustart nach
/// `restore_einspielen` schließt die Verbindung nicht sauber, die WAL kann Stunden an
/// Daten enthalten.
fn wal_einarbeiten(db: &Path) -> Result<(), String> {
    let conn = rusqlite::Connection::open(db).map_err(|f| f.to_string())?;
    conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE)")
        .map_err(|f| f.to_string())?;
    drop(conn);
    Ok(())
}

/// Beim App-Start VOR dem Öffnen der DB aufrufen: spielt einen Restore-Kandidaten ein.
/// Die bisherige Datenbank bleibt (inkl. eingearbeiteter WAL) als Rollback-Kopie liegen;
/// liefert true, wenn getauscht wurde.
pub fn restore_anwenden(ordner: &Path) -> bool {
    let kandidat = ordner.join(RESTORE_KANDIDAT);
    if !kandidat.is_file() {
        return false;
    }
    let ziel = crate::db::datenbank_pfad(ordner);
    if let Err(grund) = pruefe_backup(&kandidat) {
        // Kandidat unbrauchbar (Datei nachträglich verändert?) – liegen lassen wäre eine Schleife
        let _ = std::fs::remove_file(&kandidat);
        restore_status_schreiben(ordner, &format!("verworfen: {grund}"));
        return false;
    }
    let rollback = ordner.join(ROLLBACK_KOPIE);
    if ziel.exists() {
        // 1) WAL der alten DB in die Hauptdatei einarbeiten, 2) erst dann umbenennen
        if let Err(grund) = wal_einarbeiten(&ziel) {
            let _ = std::fs::remove_file(&kandidat);
            restore_status_schreiben(
                ordner,
                &format!("verworfen: alte Datenbank konnte nicht gesichert werden ({grund})"),
            );
            return false;
        }
        if std::fs::rename(&ziel, &rollback).is_err() {
            let _ = std::fs::remove_file(&kandidat);
            restore_status_schreiben(
                ordner,
                "verworfen: alte Datenbank konnte nicht gesichert werden",
            );
            return false;
        }
    }
    // Journalreste der alten DB erst NACH der Sicherung entfernen (sie sind jetzt leer)
    let _ = std::fs::remove_file(ziel.with_extension("db-wal"));
    let _ = std::fs::remove_file(ziel.with_extension("db-shm"));
    let _ = std::fs::remove_file(kandidat.with_extension("db-wal"));
    let _ = std::fs::remove_file(kandidat.with_extension("db-shm"));
    if std::fs::rename(&kandidat, &ziel).is_err() {
        // Tausch gescheitert: alte Datenbank zurückholen
        let _ = std::fs::rename(&rollback, &ziel);
        let _ = std::fs::remove_file(&kandidat);
        restore_status_schreiben(ordner, "verworfen: Datenbank konnte nicht getauscht werden");
        return false;
    }
    restore_status_schreiben(ordner, "ok");
    true
}

/// Startet die App nach einem Restore nicht (Öffnen/Migration scheitert): alte DB zurück.
pub fn restore_rueckgaengig(ordner: &Path) -> bool {
    let rollback = ordner.join(ROLLBACK_KOPIE);
    if !rollback.is_file() {
        return false;
    }
    let ziel = crate::db::datenbank_pfad(ordner);
    let _ = std::fs::remove_file(ziel.with_extension("db-wal"));
    let _ = std::fs::remove_file(ziel.with_extension("db-shm"));
    let _ = std::fs::remove_file(&ziel);
    std::fs::rename(&rollback, &ziel).is_ok()
}

/// Nach erfolgreichem Start: Rollback-Kopie entsorgen.
pub fn rollback_kopie_entfernen(ordner: &Path) {
    let _ = std::fs::remove_file(ordner.join(ROLLBACK_KOPIE));
}

#[derive(Serialize)]
pub struct SweepErgebnis {
    pub geloescht: u32,
    pub behalten: u32,
}

/// Orphan-Sweep (ADR 0008): löscht Dateien unter files/, die in keiner Tabelle
/// mehr referenziert sind. Die Pfadliste kommt aus dem Webview (alle Repositories).
/// Symlinks werden weder verfolgt noch gelöscht – der Sweep bleibt strikt in files/.
#[tauri::command(async)]
pub async fn verwaiste_dateien_loeschen(
    app: tauri::AppHandle,
    referenzierte_pfade: Vec<String>,
) -> Result<SweepErgebnis, String> {
    let datenordner = datenordner(&app)?;
    tauri::async_runtime::spawn_blocking(move || sweep(&datenordner, &referenzierte_pfade))
        .await
        .map_err(|_| "Aufräumen abgebrochen.".to_string())?
}

fn sweep(datenordner: &Path, referenzierte_pfade: &[String]) -> Result<SweepErgebnis, String> {
    let basis = datenordner.join("files");
    let mut ergebnis = SweepErgebnis {
        geloescht: 0,
        behalten: 0,
    };
    let Ok(basis_meta) = std::fs::symlink_metadata(&basis) else {
        return Ok(ergebnis);
    };
    if !basis_meta.is_dir() {
        return Ok(ergebnis);
    }
    let behalten: HashSet<PathBuf> = referenzierte_pfade
        .iter()
        .filter(|p| p.starts_with("files/") && !p.contains(".."))
        .map(|p| datenordner.join(p))
        .collect();
    let mut stapel = vec![basis];
    while let Some(ordner) = stapel.pop() {
        let Ok(eintraege) = std::fs::read_dir(&ordner) else {
            continue;
        };
        for eintrag in eintraege.flatten() {
            let pfad = eintrag.path();
            let Ok(meta) = std::fs::symlink_metadata(&pfad) else {
                continue;
            };
            if meta.file_type().is_symlink() {
                continue; // nie über Symlinks hinaus – weder folgen noch löschen
            }
            if meta.is_dir() {
                stapel.push(pfad);
            } else if behalten.contains(&pfad) {
                ergebnis.behalten += 1;
            } else if std::fs::remove_file(&pfad).is_ok() {
                ergebnis.geloescht += 1;
            }
        }
    }
    Ok(ergebnis)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_ordner(name: &str) -> PathBuf {
        let p =
            std::env::temp_dir().join(format!("anderstand-sweep-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        std::fs::create_dir_all(p.join("files/2026/08")).unwrap();
        p
    }

    #[test]
    fn sweep_loescht_nur_unreferenzierte_dateien_und_folgt_keinen_symlinks() {
        let ordner = temp_ordner("a");
        std::fs::write(ordner.join("files/2026/08/bleibt.png"), b"x").unwrap();
        std::fs::write(ordner.join("files/2026/08/weg.png"), b"x").unwrap();
        // Symlink auf eine Datei AUSSERHALB von files/ – darf nicht gelöscht werden
        let extern_datei = ordner.join("wichtig.txt");
        std::fs::write(&extern_datei, b"wichtig").unwrap();
        std::os::unix::fs::symlink(&extern_datei, ordner.join("files/2026/08/link.txt")).unwrap();
        // Symlink auf einen Ordner außerhalb – darf nicht durchlaufen werden
        let extern_ordner = ordner.join("extern");
        std::fs::create_dir_all(&extern_ordner).unwrap();
        std::fs::write(extern_ordner.join("geheim.txt"), b"g").unwrap();
        std::os::unix::fs::symlink(&extern_ordner, ordner.join("files/2026/08/ordnerlink"))
            .unwrap();

        let ergebnis = sweep(&ordner, &["files/2026/08/bleibt.png".to_string()]).unwrap();
        assert_eq!(ergebnis.behalten, 1);
        assert_eq!(ergebnis.geloescht, 1);
        assert!(ordner.join("files/2026/08/bleibt.png").exists());
        assert!(!ordner.join("files/2026/08/weg.png").exists());
        assert!(extern_datei.exists());
        assert!(extern_ordner.join("geheim.txt").exists());
        let _ = std::fs::remove_dir_all(&ordner);
    }

    #[test]
    fn restore_sichert_wal_inhalt_der_alten_datenbank() {
        let ordner = temp_ordner("c");
        let ziel = crate::db::datenbank_pfad(&ordner);
        // Alte DB im WAL-Modus mit Daten, die NUR in der WAL liegen (kein Checkpoint)
        let mut alt = rusqlite::Connection::open(&ziel).unwrap();
        crate::db::einrichten(&alt).unwrap();
        alt.execute_batch("PRAGMA wal_autocheckpoint=0").unwrap();
        crate::migrationen::migrieren(&mut alt).unwrap();
        alt.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES ('nur-in-wal', 'x', 0)",
            [],
        )
        .unwrap();
        // Verbindung „vergessen" = Prozess ohne sqlite3_close beendet
        std::mem::forget(alt);
        assert!(ziel.with_extension("db-wal").exists());
        // Kandidat: frische, gültige DB
        let kandidat = ordner.join(RESTORE_KANDIDAT);
        let mut neu = rusqlite::Connection::open(&kandidat).unwrap();
        crate::db::einrichten(&neu).unwrap();
        crate::migrationen::migrieren(&mut neu).unwrap();
        drop(neu);

        assert!(restore_anwenden(&ordner));
        assert_eq!(
            std::fs::read_to_string(ordner.join(RESTORE_STATUS)).unwrap(),
            "ok"
        );
        // Rollback-Kopie enthält den WAL-Datensatz
        let rollback = rusqlite::Connection::open(ordner.join(ROLLBACK_KOPIE)).unwrap();
        let anzahl: i64 = rollback
            .query_row(
                "SELECT COUNT(*) FROM settings WHERE key = 'nur-in-wal'",
                [],
                |z| z.get(0),
            )
            .unwrap();
        assert_eq!(anzahl, 1);
        drop(rollback);
        // Rückgängig: alte DB samt Datensatz wieder aktiv
        assert!(restore_rueckgaengig(&ordner));
        let zurueck = rusqlite::Connection::open(&ziel).unwrap();
        let anzahl: i64 = zurueck
            .query_row(
                "SELECT COUNT(*) FROM settings WHERE key = 'nur-in-wal'",
                [],
                |z| z.get(0),
            )
            .unwrap();
        assert_eq!(anzahl, 1);
        let _ = std::fs::remove_dir_all(&ordner);
    }

    #[test]
    fn pruefe_backup_lehnt_fremde_und_kaputte_dateien_ab() {
        let ordner = temp_ordner("b");
        let kaputt = ordner.join("kaputt.db");
        std::fs::write(&kaputt, b"SQLite format 3\0 nicht wirklich").unwrap();
        assert!(pruefe_backup(&kaputt).is_err());
        // Gültige SQLite-DB ohne Anderstand-Schema
        let fremd = ordner.join("fremd.db");
        let conn = rusqlite::Connection::open(&fremd).unwrap();
        conn.execute("CREATE TABLE x (id INTEGER)", []).unwrap();
        drop(conn);
        assert!(pruefe_backup(&fremd)
            .unwrap_err()
            .contains("Migrationstabelle"));
        // Echte Anderstand-DB (alle Migrationen) wird akzeptiert
        let echt = ordner.join("echt.db");
        let mut conn = rusqlite::Connection::open(&echt).unwrap();
        crate::db::einrichten(&conn).unwrap();
        crate::migrationen::migrieren(&mut conn).unwrap();
        drop(conn);
        assert!(pruefe_backup(&echt).is_ok());
        // Unbekannte (neuere) Migration wird abgelehnt
        let conn = rusqlite::Connection::open(&echt).unwrap();
        conn.execute(
            "INSERT INTO migrationen (name, angewandt_am) VALUES ('9999_zukunft', 0)",
            [],
        )
        .unwrap();
        drop(conn);
        assert!(pruefe_backup(&echt).unwrap_err().contains("neueren"));
        let _ = std::fs::remove_dir_all(&ordner);
    }
}

#[derive(Serialize)]
pub struct UpdateInfo {
    pub aktuelle_version: String,
    pub neueste_version: Option<String>,
    pub url: Option<String>,
}

/// Prüft die neueste Version auf GitHub Releases (andershow88/anderstand).
#[tauri::command(async)]
pub async fn update_pruefen(app: tauri::AppHandle) -> Result<UpdateInfo, String> {
    let aktuelle = app.package_info().version.to_string();
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .user_agent("Anderstand")
        .build()
        .map_err(|_| "HTTP-Client konnte nicht erstellt werden.".to_string())?;
    let antwort = client
        .get("https://api.github.com/repos/andershow88/anderstand/releases/latest")
        .send()
        .await
        .map_err(|_| {
            "GitHub ist nicht erreichbar – bitte Internetverbindung prüfen.".to_string()
        })?;
    if antwort.status() == 404 {
        // Noch kein Release veröffentlicht
        return Ok(UpdateInfo {
            aktuelle_version: aktuelle,
            neueste_version: None,
            url: None,
        });
    }
    if !antwort.status().is_success() {
        return Err(format!("GitHub: HTTP {}.", antwort.status().as_u16()));
    }
    #[derive(serde::Deserialize)]
    struct Release {
        tag_name: String,
        html_url: String,
    }
    let text = antwort
        .text()
        .await
        .map_err(|_| "GitHub-Antwort nicht lesbar.".to_string())?;
    let release: Release =
        serde_json::from_str(&text).map_err(|_| "GitHub-Antwort nicht lesbar.".to_string())?;
    Ok(UpdateInfo {
        aktuelle_version: aktuelle,
        neueste_version: Some(release.tag_name.trim_start_matches('v').to_string()),
        url: Some(release.html_url),
    })
}
