//! Datei-Anhänge (1.5): Ablage unter `<Datenordner>/files/JJJJ/MM/` – in der DB stehen nur Metadaten.

use std::fs;
use std::path::{Component, Path, PathBuf};

use base64::Engine as _;
use tauri::Manager;

use crate::DATENORDNER;

fn datenordner(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .data_dir()
        .map(|d| d.join(DATENORDNER))
        .map_err(|_| "Datenordner nicht verfügbar.".to_string())
}

/// Erlaubt nur einfache relative Pfade unterhalb von files/ (kein .., keine Absolutpfade).
fn pruefe_relativpfad(pfad: &str) -> Result<(), String> {
    let p = Path::new(pfad);
    let ok = p.is_relative()
        && p.starts_with("files")
        && p.components().all(|c| matches!(c, Component::Normal(_)));
    if ok {
        Ok(())
    } else {
        Err("Ungültiger Dateipfad.".to_string())
    }
}

fn sicherer_dateiname(name: &str) -> String {
    let bereinigt: String = name
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || ".-_".contains(c) {
                c
            } else {
                '_'
            }
        })
        .collect();
    let gekuerzt = bereinigt.trim_matches(|c: char| c == '_' || c == '.');
    if gekuerzt.is_empty() {
        "datei".to_string()
    } else {
        gekuerzt.chars().take(80).collect()
    }
}

/// Speichert Bytes (Base64) unter files/JJJJ/MM/<zufall>-<name> und liefert den relativen Pfad.
#[tauri::command]
pub fn anhang_speichern(
    app: tauri::AppHandle,
    dateiname: String,
    daten_base64: String,
) -> Result<String, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(daten_base64)
        .map_err(|_| "Anhang konnte nicht gelesen werden (Base64).".to_string())?;
    let jetzt = time_jetzt();
    let relativ = format!(
        "files/{}/{:02}/{}-{}",
        jetzt.0,
        jetzt.1,
        zufalls_id(),
        sicherer_dateiname(&dateiname)
    );
    let ziel = datenordner(&app)?.join(&relativ);
    if let Some(eltern) = ziel.parent() {
        fs::create_dir_all(eltern).map_err(|e| format!("Ordner nicht anlegbar: {e}"))?;
    }
    fs::write(&ziel, bytes).map_err(|e| format!("Anhang nicht speicherbar: {e}"))?;
    Ok(relativ)
}

/// Löst einen files/-Relativpfad auf und stellt sicher, dass das Ziel auch NACH dem Auflösen
/// von Symlinks unter files/ liegt (kein Symlink darf aus dem Datenordner hinausführen).
/// Ok(None) = Datei existiert nicht.
fn sicherer_files_pfad(datenordner: &Path, pfad: &str) -> Result<Option<PathBuf>, String> {
    pruefe_relativpfad(pfad)?;
    let wurzel = datenordner.join("files");
    let ziel = datenordner.join(pfad);
    let Ok(ziel_meta) = fs::symlink_metadata(&ziel) else {
        return Ok(None);
    };
    if ziel_meta.file_type().is_symlink() {
        return Err("Ungültiger Anhangspfad.".to_string());
    }
    let wurzel_kanonisch = wurzel
        .canonicalize()
        .map_err(|_| "Anhang nicht gefunden.".to_string())?;
    let ziel_kanonisch = ziel
        .canonicalize()
        .map_err(|_| "Anhang nicht gefunden.".to_string())?;
    if !ziel_kanonisch.starts_with(&wurzel_kanonisch) {
        return Err("Ungültiger Anhangspfad.".to_string());
    }
    Ok(Some(ziel_kanonisch))
}

/// Liest einen zuvor gespeicherten Anhang (für die Anzeige im Verlauf).
#[tauri::command]
pub fn anhang_lesen(app: tauri::AppHandle, pfad: String) -> Result<String, String> {
    let quelle = sicherer_files_pfad(&datenordner(&app)?, &pfad)?
        .ok_or_else(|| "Anhang nicht gefunden.".to_string())?;
    let bytes = fs::read(&quelle).map_err(|_| "Anhang nicht gefunden.".to_string())?;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

/// Interaktiver Bildschirmausschnitt über macOS `screencapture -i` (native Auswahl).
/// `None` = Nutzer hat mit Esc abgebrochen (keine Datei entstanden).
#[tauri::command(async)]
pub fn bildschirmfoto_aufnehmen(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let ziel = app
        .path()
        .app_cache_dir()
        .map_err(|_| "Cache-Ordner nicht verfügbar.".to_string())?
        .join(format!("screenshot-{}.png", zufalls_id()));
    if let Some(eltern) = ziel.parent() {
        let _ = fs::create_dir_all(eltern);
    }
    let status = std::process::Command::new("/usr/sbin/screencapture")
        .args(["-i", "-x", "-t", "png"])
        .arg(&ziel)
        .status()
        .map_err(|e| format!("Bildschirmaufnahme nicht startbar: {e}"))?;
    let _ = status; // Exit-Code ist bei Abbruch nicht verlässlich – die Datei entscheidet
    match fs::read(&ziel) {
        Ok(bytes) if !bytes.is_empty() => {
            let _ = fs::remove_file(&ziel);
            Ok(Some(
                base64::engine::general_purpose::STANDARD.encode(bytes),
            ))
        }
        _ => {
            let _ = fs::remove_file(&ziel);
            Ok(None)
        }
    }
}

/// Löscht eine Anhangsdatei unter files/ (Aufräumen beim Verlauf-Löschen).
/// Bereits fehlende Dateien gelten als erledigt.
#[tauri::command]
pub fn anhang_loeschen(app: tauri::AppHandle, pfad: String) -> Result<(), String> {
    let Some(ziel) = sicherer_files_pfad(&datenordner(&app)?, &pfad)? else {
        return Ok(());
    };
    match fs::remove_file(&ziel) {
        Ok(()) => Ok(()),
        Err(f) if f.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(f) => Err(format!("Anhang nicht löschbar: {f}")),
    }
}

/// Export-Ziele absichern: absolut, erwartete Endung UND keine Systempfade –
/// der Command ist aus der WebView aufrufbar und darf z. B. nie unter
/// ~/Library (LaunchAgents!) oder /System schreiben.
fn pruefe_exportziel(pfad: &str, endungen: &[&str]) -> Result<(), String> {
    let ziel = std::path::Path::new(pfad);
    if !ziel.is_absolute() {
        return Err("Ungültiger Zielpfad.".to_string());
    }
    if pfad.contains("/../") {
        return Err("Ungültiger Zielpfad.".to_string());
    }
    let gesperrt = ["/System/", "/usr/", "/bin/", "/sbin/", "/etc/", "/Library/"];
    if gesperrt.iter().any(|g| pfad.starts_with(g)) {
        return Err("In Systemordner darf nicht exportiert werden.".to_string());
    }
    if let Some(home) = std::env::var_os("HOME") {
        let library = std::path::Path::new(&home).join("Library");
        if ziel.starts_with(&library) {
            return Err("In den Library-Ordner darf nicht exportiert werden.".to_string());
        }
        // Auch über Symlinks darf es nicht in Systemordner gehen: den Elternordner kanonisieren
        if let Some(eltern) = ziel.parent() {
            if let Ok(kanonisch) = eltern.canonicalize() {
                let k = kanonisch.display().to_string();
                if gesperrt
                    .iter()
                    .any(|g| k.starts_with(g.trim_end_matches('/')))
                    || kanonisch.starts_with(&library)
                {
                    return Err("In Systemordner darf nicht exportiert werden.".to_string());
                }
            }
        }
    }
    let endung = ziel
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase());
    match endung {
        Some(e) if endungen.contains(&e.as_str()) => Ok(()),
        _ => Err(format!(
            "Ungültige Dateiendung – erlaubt: {}.",
            endungen.join(", ")
        )),
    }
}

/// Schreibt eine vom Nutzer per Speichern-Dialog gewählte Exportdatei (Text, UTF-8).
#[tauri::command]
pub fn export_schreiben(pfad: String, inhalt: String) -> Result<(), String> {
    pruefe_exportziel(&pfad, &["json", "csv"])?;
    fs::write(&pfad, inhalt).map_err(|e| format!("Export nicht speicherbar: {e}"))
}

/// Schreibt ein Werkzeug-Ergebnis (PDF, Bild, Text …) an einen per Dialog gewählten Pfad.
#[tauri::command]
pub fn werkzeug_exportieren(pfad: String, daten_base64: String) -> Result<(), String> {
    pruefe_exportziel(
        &pfad,
        &[
            "pdf", "png", "jpg", "jpeg", "webp", "txt", "md", "csv", "json", "docx", "xlsx", "zip",
        ],
    )?;
    let bytes = base64_dekodieren(&daten_base64)?;
    fs::write(&pfad, bytes).map_err(|e| format!("Datei nicht speicherbar: {e}"))
}

/// Schreibt ein Galerie-Bild (Base64) an einen vom Nutzer gewählten Pfad.
#[tauri::command]
pub fn bild_exportieren(pfad: String, daten_base64: String) -> Result<(), String> {
    pruefe_exportziel(&pfad, &["png", "jpg", "jpeg", "webp"])?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(daten_base64)
        .map_err(|_| "Bilddaten nicht lesbar.".to_string())?;
    fs::write(&pfad, bytes).map_err(|e| format!("Bild nicht speicherbar: {e}"))
}

/// Base64-Brücke für Commands, die Bytes über die JSON-IPC austauschen.
pub(crate) fn base64_dekodieren(daten: &str) -> Result<Vec<u8>, String> {
    base64::engine::general_purpose::STANDARD
        .decode(daten)
        .map_err(|_| "Daten nicht lesbar (Base64).".to_string())
}

pub(crate) fn base64_kodieren(bytes: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

pub(crate) fn zufalls_id() -> String {
    // Ohne Zusatz-Crate: Zeit + Adresse einer frischen Allokation reichen für Dateinamen
    let zeit = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{zeit:x}")
}

fn time_jetzt() -> (i32, u32) {
    use std::time::{SystemTime, UNIX_EPOCH};
    let sekunden = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0) as i64;
    // Zivile Datumsrechnung (Howard Hinnant), reicht für Jahr/Monat der Ablage
    let tage = sekunden.div_euclid(86_400);
    let z = tage + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let monat = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let jahr = if monat <= 2 { y + 1 } else { y } as i32;
    (jahr, monat)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relativpfade_werden_geprueft() {
        assert!(pruefe_relativpfad("files/2026/08/x.png").is_ok());
        assert!(pruefe_relativpfad("files/../geheim").is_err());
        assert!(pruefe_relativpfad("/etc/passwd").is_err());
        assert!(pruefe_relativpfad("woanders/x.png").is_err());
    }

    #[test]
    fn exportziele_brauchen_absolute_pfade_und_endung() {
        assert!(pruefe_exportziel("/tmp/export.json", &["json", "csv"]).is_ok());
        assert!(pruefe_exportziel("/tmp/Export.CSV", &["json", "csv"]).is_ok());
        assert!(pruefe_exportziel("relativ.json", &["json", "csv"]).is_err());
        assert!(pruefe_exportziel("/tmp/boese.sh", &["json", "csv"]).is_err());
        assert!(pruefe_exportziel("/tmp/ohne-endung", &["json", "csv"]).is_err());
    }

    #[test]
    fn exportziele_meiden_systemordner_und_library() {
        assert!(pruefe_exportziel("/System/tmp/a.json", &["json"]).is_err());
        assert!(pruefe_exportziel("/etc/a.json", &["json"]).is_err());
        assert!(pruefe_exportziel("/Library/LaunchAgents/a.json", &["json"]).is_err());
        assert!(pruefe_exportziel("/tmp/../etc/a.json", &["json"]).is_err());
        let home = std::env::var("HOME").unwrap();
        assert!(
            pruefe_exportziel(&format!("{home}/Library/LaunchAgents/a.json"), &["json"]).is_err()
        );
        assert!(pruefe_exportziel(&format!("{home}/Downloads/a.json"), &["json"]).is_ok());
    }

    #[test]
    fn files_pfade_folgen_keinen_symlinks_nach_aussen() {
        let ordner = std::env::temp_dir().join(format!("anderstand-files-{}", std::process::id()));
        let _ = fs::remove_dir_all(&ordner);
        fs::create_dir_all(ordner.join("files/2026/08")).unwrap();
        fs::write(ordner.join("files/2026/08/echt.png"), b"x").unwrap();
        let geheim = ordner.join("geheim.txt");
        fs::write(&geheim, b"g").unwrap();
        std::os::unix::fs::symlink(&geheim, ordner.join("files/2026/08/link.txt")).unwrap();

        assert!(sicherer_files_pfad(&ordner, "files/2026/08/echt.png")
            .unwrap()
            .is_some());
        assert!(sicherer_files_pfad(&ordner, "files/2026/08/fehlt.png")
            .unwrap()
            .is_none());
        assert!(sicherer_files_pfad(&ordner, "files/2026/08/link.txt").is_err());
        assert!(sicherer_files_pfad(&ordner, "files/../geheim.txt").is_err());
        let _ = fs::remove_dir_all(&ordner);
    }

    #[test]
    fn dateinamen_werden_bereinigt() {
        assert_eq!(sicherer_dateiname("Bild (1).png"), "Bild__1_.png");
        assert_eq!(sicherer_dateiname("../../böse"), "böse");
        assert_eq!(sicherer_dateiname("///"), "datei");
    }

    #[test]
    fn jahr_und_monat_stimmen() {
        let (jahr, monat) = time_jetzt();
        assert!(jahr >= 2026);
        assert!((1..=12).contains(&monat));
    }
}
