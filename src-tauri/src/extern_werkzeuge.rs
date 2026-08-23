//! Externe Werkzeuge (5.3/5.4): qpdf, Ghostscript und LibreOffice erkennen und mit
//! festen Argumentgerüsten aufrufen. Bewusst KEIN generischer „führe Binary aus"-Command –
//! die WebView darf nur die hier definierten, geprüften Operationen starten.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;

/// Suchpfade für Homebrew/System; PATH der App ist unter macOS oft minimal.
const SUCHPFADE: &[&str] = &["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];

fn finde_in_suchpfaden(name: &str) -> Option<PathBuf> {
    for basis in SUCHPFADE {
        let kandidat = Path::new(basis).join(name);
        if kandidat.is_file() {
            return Some(kandidat);
        }
    }
    None
}

pub fn finde_qpdf() -> Option<PathBuf> {
    finde_in_suchpfaden("qpdf")
}

pub fn finde_ghostscript() -> Option<PathBuf> {
    finde_in_suchpfaden("gs")
}

pub fn finde_soffice() -> Option<PathBuf> {
    let app = Path::new("/Applications/LibreOffice.app/Contents/MacOS/soffice");
    if app.is_file() {
        return Some(app.to_path_buf());
    }
    finde_in_suchpfaden("soffice")
}

#[derive(Serialize)]
pub struct WerkzeugStatus {
    pub qpdf: Option<String>,
    pub ghostscript: Option<String>,
    pub soffice: Option<String>,
}

/// Meldet, welche externen Werkzeuge installiert sind (Pfade für die Anzeige).
#[tauri::command]
pub fn externe_werkzeuge_status() -> WerkzeugStatus {
    WerkzeugStatus {
        qpdf: finde_qpdf().map(|p| p.display().to_string()),
        ghostscript: finde_ghostscript().map(|p| p.display().to_string()),
        soffice: finde_soffice().map(|p| p.display().to_string()),
    }
}

/// Läuft ein Kommando und liefert stderr-Auszug bei Fehlschlag (deutsch verpackt vom Aufrufer).
fn ausfuehren(programm: &Path, args: &[&str]) -> Result<(), String> {
    let ausgabe = Command::new(programm)
        .args(args)
        .output()
        .map_err(|f| format!("Start fehlgeschlagen: {f}"))?;
    if ausgabe.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&ausgabe.stderr);
    let auszug: String = stderr.trim().chars().take(300).collect();
    Err(if auszug.is_empty() {
        format!("Exit-Code {}", ausgabe.status.code().unwrap_or(-1))
    } else {
        auszug
    })
}

/// Temporäre Ein-/Ausgabedateien im App-Cache; Rückgabe = Bytes der Ausgabedatei.
fn mit_temp_dateien<F>(
    app: &tauri::AppHandle,
    eingabe: &[u8],
    eingabe_endung: &str,
    ausgabe_endung: &str,
    lauf: F,
) -> Result<Vec<u8>, String>
where
    F: FnOnce(&Path, &Path) -> Result<(), String>,
{
    use tauri::Manager;
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|_| "Cache-Ordner nicht verfügbar.".to_string())?
        .join("werkzeuge");
    std::fs::create_dir_all(&cache).map_err(|f| format!("Cache nicht anlegbar: {f}"))?;
    let kennung = crate::dateien::zufalls_id();
    let ein = cache.join(format!("{kennung}-ein.{eingabe_endung}"));
    let aus = cache.join(format!("{kennung}-aus.{ausgabe_endung}"));
    std::fs::write(&ein, eingabe).map_err(|f| format!("Eingabe nicht schreibbar: {f}"))?;
    let ergebnis = lauf(&ein, &aus).and_then(|()| {
        std::fs::read(&aus).map_err(|_| "Das Werkzeug hat keine Ausgabedatei erzeugt.".to_string())
    });
    let _ = std::fs::remove_file(&ein);
    let _ = std::fs::remove_file(&aus);
    ergebnis
}

fn qpdf_pfad() -> Result<PathBuf, String> {
    finde_qpdf().ok_or_else(|| {
        "qpdf ist nicht installiert. Installation: `brew install qpdf` – danach dieses Werkzeug erneut öffnen.".to_string()
    })
}

/// PDF mit AES-256 verschlüsseln (qpdf --encrypt), Nutzer- und Besitzer-Passwort identisch.
#[tauri::command]
pub fn pdf_verschluesseln(
    app: tauri::AppHandle,
    daten_base64: String,
    passwort: String,
) -> Result<String, String> {
    if passwort.is_empty() {
        return Err("Bitte ein Passwort angeben.".to_string());
    }
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let qpdf = qpdf_pfad()?;
    let ausgabe = mit_temp_dateien(&app, &bytes, "pdf", "pdf", |ein, aus| {
        ausfuehren(
            &qpdf,
            &[
                "--encrypt",
                &passwort,
                &passwort,
                "256",
                "--",
                &ein.display().to_string(),
                &aus.display().to_string(),
            ],
        )
        .map_err(|f| format!("Verschlüsseln fehlgeschlagen: {f}"))
    })?;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}

/// PDF entschlüsseln (qpdf --decrypt --password=…).
#[tauri::command]
pub fn pdf_entschluesseln(
    app: tauri::AppHandle,
    daten_base64: String,
    passwort: String,
) -> Result<String, String> {
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let qpdf = qpdf_pfad()?;
    let passwort_arg = format!("--password={passwort}");
    let ausgabe = mit_temp_dateien(&app, &bytes, "pdf", "pdf", |ein, aus| {
        ausfuehren(
            &qpdf,
            &[
                "--decrypt",
                &passwort_arg,
                &ein.display().to_string(),
                &aus.display().to_string(),
            ],
        )
        .map_err(|f| {
            if f.contains("invalid password") {
                "Das Passwort ist falsch.".to_string()
            } else {
                format!("Entschlüsseln fehlgeschlagen: {f}")
            }
        })
    })?;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}

/// PDF komprimieren: Ghostscript (Bild-Downsampling, /ebook) – deutlich stärker als qpdf.
#[tauri::command]
pub fn pdf_komprimieren(app: tauri::AppHandle, daten_base64: String) -> Result<String, String> {
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let gs = finde_ghostscript().ok_or_else(|| {
        "Ghostscript ist nicht installiert. Installation: `brew install ghostscript`.".to_string()
    })?;
    let ausgabe = mit_temp_dateien(&app, &bytes, "pdf", "pdf", |ein, aus| {
        ausfuehren(
            &gs,
            &[
                "-sDEVICE=pdfwrite",
                "-dCompatibilityLevel=1.5",
                "-dPDFSETTINGS=/ebook",
                "-dNOPAUSE",
                "-dQUIET",
                "-dBATCH",
                &format!("-sOutputFile={}", aus.display()),
                &ein.display().to_string(),
            ],
        )
        .map_err(|f| format!("Komprimieren fehlgeschlagen: {f}"))
    })?;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suchpfade_liefern_nur_existierende_dateien() {
        // /usr/bin/true existiert auf jedem macOS – das Muster funktioniert
        assert!(finde_in_suchpfaden("true").is_some());
        assert!(finde_in_suchpfaden("gibt-es-sicher-nicht-xyz").is_none());
    }
}

/// LibreOffice headless (Merkuly-Kommandozeile): frisches Profil je Aufruf, 90-s-Timeout.
/// `convert_to` ist ein festes Argument aus den Commands unten – nie Nutzereingabe.
fn soffice_konvertieren(
    app: &tauri::AppHandle,
    eingabe: &[u8],
    eingabe_endung: &str,
    convert_to: &str,
    ziel_endung: &str,
) -> Result<Vec<u8>, String> {
    use tauri::Manager;
    let soffice = finde_soffice().ok_or_else(|| {
        "LibreOffice ist nicht installiert. Installation: `brew install --cask libreoffice` oder von libreoffice.org – danach dieses Werkzeug erneut öffnen.".to_string()
    })?;
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|_| "Cache-Ordner nicht verfügbar.".to_string())?
        .join("werkzeuge");
    let kennung = crate::dateien::zufalls_id();
    let arbeitsordner = cache.join(format!("soffice-{kennung}"));
    let profilordner = cache.join(format!("soffice-profil-{kennung}"));
    std::fs::create_dir_all(&arbeitsordner).map_err(|f| format!("Cache nicht anlegbar: {f}"))?;
    std::fs::create_dir_all(&profilordner).map_err(|f| format!("Cache nicht anlegbar: {f}"))?;
    let eingabe_pfad = arbeitsordner.join(format!("eingabe.{eingabe_endung}"));
    std::fs::write(&eingabe_pfad, eingabe).map_err(|f| format!("Eingabe nicht schreibbar: {f}"))?;

    let ergebnis = (|| {
        let mut kind = Command::new(&soffice)
            .arg(format!(
                "-env:UserInstallation=file://{}",
                profilordner.display()
            ))
            .args([
                "--headless",
                "--norestore",
                "--nolockcheck",
                "--nologo",
                "--nodefault",
            ])
            .args(["--convert-to", convert_to, "--outdir"])
            .arg(&arbeitsordner)
            .arg(&eingabe_pfad)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn()
            .map_err(|f| format!("LibreOffice konnte nicht gestartet werden: {f}"))?;
        // 90-s-Timeout wie die Referenz: pollen, dann hart beenden
        let frist = std::time::Instant::now() + std::time::Duration::from_secs(90);
        loop {
            match kind.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) if std::time::Instant::now() > frist => {
                    let _ = kind.kill();
                    return Err(
                        "Die Konvertierung hat zu lange gedauert (über 90 Sekunden) und wurde abgebrochen.".to_string(),
                    );
                }
                Ok(None) => std::thread::sleep(std::time::Duration::from_millis(200)),
                Err(f) => return Err(format!("LibreOffice-Prozess verloren: {f}")),
            }
        }
        let ziel_pfad = arbeitsordner.join(format!("eingabe.{ziel_endung}"));
        std::fs::read(&ziel_pfad).map_err(|_| {
            "LibreOffice konnte die Datei nicht konvertieren – ist die Eingabe gültig?".to_string()
        })
    })();

    let _ = std::fs::remove_dir_all(&arbeitsordner);
    let _ = std::fs::remove_dir_all(&profilordner);
    ergebnis
}

const OFFICE_EINGABEN: &[&str] = &[
    "docx", "doc", "xlsx", "xls", "pptx", "ppt", "odt", "ods", "odp", "rtf", "txt", "html", "csv",
];
const OFFICE_ZIELE: &[&str] = &["docx", "xlsx", "html", "odt", "rtf", "txt"];

/// Office-Dokument → PDF (LibreOffice, optional installiert).
#[tauri::command(async)]
pub async fn office_zu_pdf(
    app: tauri::AppHandle,
    daten_base64: String,
    endung: String,
) -> Result<String, String> {
    let endung = endung.to_ascii_lowercase();
    if !OFFICE_EINGABEN.contains(&endung.as_str()) {
        return Err(format!(
            "Dateityp .{endung} wird nicht unterstützt. Erlaubt: {}.",
            OFFICE_EINGABEN.join(", ")
        ));
    }
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let ausgabe = tauri::async_runtime::spawn_blocking(move || {
        soffice_konvertieren(&app, &bytes, &endung, "pdf", "pdf")
    })
    .await
    .map_err(|_| "Konvertierung abgebrochen.".to_string())??;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}

/// PDF → Office-Format (docx, xlsx, html, odt, rtf, txt).
#[tauri::command(async)]
pub async fn pdf_zu_office(
    app: tauri::AppHandle,
    daten_base64: String,
    ziel_format: String,
) -> Result<String, String> {
    let ziel = ziel_format.to_ascii_lowercase();
    if !OFFICE_ZIELE.contains(&ziel.as_str()) {
        return Err(format!(
            "Zielformat {ziel} wird nicht unterstützt. Erlaubt: {}.",
            OFFICE_ZIELE.join(", ")
        ));
    }
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let ausgabe = tauri::async_runtime::spawn_blocking(move || {
        let ziel_arg = ziel.clone();
        soffice_konvertieren(&app, &bytes, "pdf", &ziel_arg, &ziel)
    })
    .await
    .map_err(|_| "Konvertierung abgebrochen.".to_string())??;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}

/// PDF → PDF/A-2 (LibreOffice-Filter SelectPdfVersion=2, wie die Referenz).
#[tauri::command(async)]
pub async fn pdf_zu_pdfa(app: tauri::AppHandle, daten_base64: String) -> Result<String, String> {
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let ausgabe = tauri::async_runtime::spawn_blocking(move || {
        soffice_konvertieren(
            &app,
            &bytes,
            "pdf",
            "pdf:writer_pdf_Export:SelectPdfVersion=2",
            "pdf",
        )
    })
    .await
    .map_err(|_| "Konvertierung abgebrochen.".to_string())??;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}
