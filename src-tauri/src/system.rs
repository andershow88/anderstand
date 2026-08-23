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
#[tauri::command]
pub fn backup_erstellen(app: tauri::AppHandle, ziel_pfad: String) -> Result<(), String> {
    let ziel = Path::new(&ziel_pfad);
    if !ziel.is_absolute() || ziel.extension().and_then(|e| e.to_str()) != Some("db") {
        return Err("Bitte einen Zielpfad mit der Endung .db wählen.".to_string());
    }
    if ziel.exists() {
        return Err(
            "Die Zieldatei existiert bereits – bitte einen neuen Namen wählen.".to_string(),
        );
    }
    let db = app.state::<crate::db::Db>();
    let conn =
        db.0.lock()
            .map_err(|_| "Datenbank blockiert.".to_string())?;
    conn.execute("VACUUM INTO ?1", [&ziel_pfad])
        .map_err(|f| format!("Backup fehlgeschlagen: {f}"))?;
    Ok(())
}

/// Legt die Backup-Datei als Restore-Kandidat ab und startet die App neu;
/// beim nächsten Start tauscht `restore_anwenden` die Datenbank VOR dem Öffnen.
#[tauri::command]
pub fn restore_einspielen(app: tauri::AppHandle, quell_pfad: String) -> Result<(), String> {
    let quelle = Path::new(&quell_pfad);
    let bytes =
        std::fs::read(quelle).map_err(|_| "Die Backup-Datei ist nicht lesbar.".to_string())?;
    if !bytes.starts_with(b"SQLite format 3\0") {
        return Err("Das ist keine SQLite-Datenbank (kein Anderstand-Backup).".to_string());
    }
    let ordner = datenordner(&app)?;
    std::fs::create_dir_all(&ordner).map_err(|f| format!("Datenordner nicht anlegbar: {f}"))?;
    std::fs::write(ordner.join("anderstand-restore.db"), bytes)
        .map_err(|f| format!("Restore-Datei nicht schreibbar: {f}"))?;
    app.restart();
}

/// Beim App-Start VOR dem Öffnen der DB aufrufen: spielt einen Restore-Kandidaten ein.
pub fn restore_anwenden(ordner: &Path) {
    let kandidat = ordner.join("anderstand-restore.db");
    if !kandidat.is_file() {
        return;
    }
    let ziel = crate::db::datenbank_pfad(ordner);
    // WAL/SHM der alten DB entfernen, sonst mischt SQLite alte Journalreste hinein
    let _ = std::fs::remove_file(ziel.with_extension("db-wal"));
    let _ = std::fs::remove_file(ziel.with_extension("db-shm"));
    if std::fs::rename(&kandidat, &ziel).is_err() {
        // Kandidat unbrauchbar? Liegen lassen wäre eine Schleife – weg damit.
        let _ = std::fs::remove_file(&kandidat);
    }
}

#[derive(Serialize)]
pub struct SweepErgebnis {
    pub geloescht: u32,
    pub behalten: u32,
}

/// Orphan-Sweep (ADR 0008): löscht Dateien unter files/, die in keiner Tabelle
/// mehr referenziert sind. Die Pfadliste kommt aus dem Webview (alle Repositories).
#[tauri::command]
pub fn verwaiste_dateien_loeschen(
    app: tauri::AppHandle,
    referenzierte_pfade: Vec<String>,
) -> Result<SweepErgebnis, String> {
    let basis = datenordner(&app)?.join("files");
    if !basis.is_dir() {
        return Ok(SweepErgebnis {
            geloescht: 0,
            behalten: 0,
        });
    }
    let behalten: HashSet<PathBuf> = referenzierte_pfade
        .iter()
        .filter(|p| p.starts_with("files/"))
        .map(|p| datenordner(&app).map(|o| o.join(p)))
        .collect::<Result<_, _>>()?;
    let mut ergebnis = SweepErgebnis {
        geloescht: 0,
        behalten: 0,
    };
    let mut stapel = vec![basis.clone()];
    while let Some(ordner) = stapel.pop() {
        let Ok(eintraege) = std::fs::read_dir(&ordner) else {
            continue;
        };
        for eintrag in eintraege.flatten() {
            let pfad = eintrag.path();
            if pfad.is_dir() {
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
