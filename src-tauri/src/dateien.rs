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

/// Liest einen zuvor gespeicherten Anhang (für die Anzeige im Verlauf).
#[tauri::command]
pub fn anhang_lesen(app: tauri::AppHandle, pfad: String) -> Result<String, String> {
    pruefe_relativpfad(&pfad)?;
    let quelle = datenordner(&app)?.join(&pfad);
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

/// Schreibt eine vom Nutzer per Speichern-Dialog gewählte Exportdatei (Text, UTF-8).
#[tauri::command]
pub fn export_schreiben(pfad: String, inhalt: String) -> Result<(), String> {
    let ziel = std::path::Path::new(&pfad);
    if !ziel.is_absolute() {
        return Err("Ungültiger Zielpfad.".to_string());
    }
    fs::write(ziel, inhalt).map_err(|e| format!("Export nicht speicherbar: {e}"))
}

/// Schreibt ein Galerie-Bild (Base64) an einen vom Nutzer gewählten Pfad.
#[tauri::command]
pub fn bild_exportieren(pfad: String, daten_base64: String) -> Result<(), String> {
    let ziel = std::path::Path::new(&pfad);
    if !ziel.is_absolute() {
        return Err("Ungültiger Zielpfad.".to_string());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(daten_base64)
        .map_err(|_| "Bilddaten nicht lesbar.".to_string())?;
    fs::write(ziel, bytes).map_err(|e| format!("Bild nicht speicherbar: {e}"))
}

fn zufalls_id() -> String {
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
