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

/// Frist für qpdf/Ghostscript – ein pathologisches PDF darf die App nicht endlos beschäftigen.
const WERKZEUG_FRIST: std::time::Duration = std::time::Duration::from_secs(120);

/// Läuft ein Kommando mit Frist; stdout wird verworfen, stderr nebenläufig gelesen (kein
/// Pipe-Stau). Bei Fristüberschreitung wird der Prozess beendet UND eingesammelt (kein Zombie).
/// Liefert bei Fehlschlag einen stderr-Auszug – Aufrufer mit Passwörtern filtern ihn weg.
fn ausfuehren(programm: &Path, args: &[&str]) -> Result<(), String> {
    use std::io::Read;
    let mut kind = Command::new(programm)
        .args(args)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|f| format!("Start fehlgeschlagen: {f}"))?;
    let stderr_leser = kind.stderr.take().map(|mut s| {
        std::thread::spawn(move || {
            let mut puffer = String::new();
            let _ = s.read_to_string(&mut puffer);
            puffer
        })
    });
    let frist = std::time::Instant::now() + WERKZEUG_FRIST;
    let status = loop {
        match kind.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if std::time::Instant::now() > frist => {
                let _ = kind.kill();
                let _ = kind.wait();
                return Err(
                    "Zeitüberschreitung (über 2 Minuten) – das Werkzeug wurde beendet.".to_string(),
                );
            }
            Ok(None) => std::thread::sleep(std::time::Duration::from_millis(100)),
            Err(f) => return Err(format!("Prozess verloren: {f}")),
        }
    };
    let stderr = stderr_leser.and_then(|h| h.join().ok()).unwrap_or_default();
    if status.success() {
        return Ok(());
    }
    let auszug: String = stderr.trim().chars().take(300).collect();
    Err(if auszug.is_empty() {
        format!("Exit-Code {}", status.code().unwrap_or(-1))
    } else {
        auszug
    })
}

/// Privater Arbeitsordner je Lauf (0700, Dateien 0600), der beim Drop restlos verschwindet –
/// auch wenn das Werkzeug mit Fehler abbricht. Entschlüsselte PDFs liegen so nie länger als
/// nötig und nie für andere Nutzer lesbar auf der Platte.
struct TempOrdner {
    pfad: PathBuf,
}

impl TempOrdner {
    fn neu(app: &tauri::AppHandle) -> Result<Self, String> {
        use std::os::unix::fs::PermissionsExt;
        use tauri::Manager;
        let cache = app
            .path()
            .app_cache_dir()
            .map_err(|_| "Cache-Ordner nicht verfügbar.".to_string())?
            .join("werkzeuge");
        std::fs::create_dir_all(&cache).map_err(|f| format!("Cache nicht anlegbar: {f}"))?;
        let pfad = cache.join(zufall_hex());
        std::fs::create_dir(&pfad).map_err(|f| format!("Arbeitsordner nicht anlegbar: {f}"))?;
        std::fs::set_permissions(&pfad, std::fs::Permissions::from_mode(0o700))
            .map_err(|f| format!("Arbeitsordner nicht absicherbar: {f}"))?;
        Ok(Self { pfad })
    }

    fn datei(&self, name: &str) -> PathBuf {
        self.pfad.join(name)
    }

    /// Schreibt eine Datei nur für den Besitzer lesbar (0600).
    fn schreibe(&self, name: &str, inhalt: &[u8]) -> Result<PathBuf, String> {
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        let pfad = self.datei(name);
        let mut datei = std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(&pfad)
            .map_err(|f| format!("Datei nicht schreibbar: {f}"))?;
        datei
            .write_all(inhalt)
            .map_err(|f| format!("Datei nicht schreibbar: {f}"))?;
        Ok(pfad)
    }
}

impl Drop for TempOrdner {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.pfad);
    }
}

/// 16 zufällige Bytes aus /dev/urandom als Hex – kryptografisch zufällige Ordnernamen.
fn zufall_hex() -> String {
    use std::io::Read;
    let mut bytes = [0u8; 16];
    if std::fs::File::open("/dev/urandom")
        .and_then(|mut f| f.read_exact(&mut bytes))
        .is_err()
    {
        // Rückfall: zeitbasiert – nur wenn /dev/urandom nicht lesbar ist
        return crate::dateien::zufalls_id();
    }
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Beim App-Start: Reste abgebrochener Läufe (Absturz, Kill) entfernen.
pub fn werkzeug_cache_aufraeumen(app: &tauri::AppHandle) {
    use tauri::Manager;
    if let Ok(cache) = app.path().app_cache_dir() {
        let _ = std::fs::remove_dir_all(cache.join("werkzeuge"));
    }
}

/// Passwörter gehen NIE über argv (sichtbar für jeden Prozess desselben Nutzers), sondern
/// über eine qpdf-Argumentdatei (`@datei`, eine Option je Zeile, 0600) – und dort immer als
/// benannte Option (`--user-password=…`), damit ein führendes „-" nie als Flag gelesen wird.
fn pruefe_passwort(passwort: &str) -> Result<(), String> {
    if passwort.is_empty() {
        return Err("Bitte ein Passwort angeben.".to_string());
    }
    if passwort
        .chars()
        .any(|c| c == '\n' || c == '\r' || c.is_control())
    {
        return Err(
            "Das Passwort darf keine Zeilenumbrüche oder Steuerzeichen enthalten.".to_string(),
        );
    }
    Ok(())
}

fn qpdf_pfad() -> Result<PathBuf, String> {
    finde_qpdf().ok_or_else(|| {
        "qpdf ist nicht installiert. Installation: `brew install qpdf` – danach dieses Werkzeug erneut öffnen.".to_string()
    })
}

/// Führt qpdf mit Argumenten aus einer 0600-Datei aus; liefert die Ausgabe-PDF.
fn qpdf_lauf(
    app: &tauri::AppHandle,
    eingabe: &[u8],
    argumente: &[String],
    fehler_praefix: &str,
) -> Result<Vec<u8>, String> {
    let qpdf = qpdf_pfad()?;
    let ordner = TempOrdner::neu(app)?;
    let ein = ordner.schreibe("ein.pdf", eingabe)?;
    let aus = ordner.datei("aus.pdf");
    let mut zeilen = argumente.to_vec();
    zeilen.push(ein.display().to_string());
    zeilen.push(aus.display().to_string());
    let args_datei = ordner.schreibe("args.txt", format!("{}\n", zeilen.join("\n")).as_bytes())?;
    // stderr NICHT durchreichen: qpdf könnte Argumente (= das Passwort) zitieren
    ausfuehren(&qpdf, &[&format!("@{}", args_datei.display())]).map_err(|f| {
        if f.contains("invalid password") {
            "Das Passwort ist falsch.".to_string()
        } else if f.starts_with("Zeitüberschreitung") || f.starts_with("Start fehlgeschlagen") {
            format!("{fehler_praefix}: {f}")
        } else {
            format!("{fehler_praefix} – qpdf hat die Datei abgelehnt (ist es ein gültiges PDF?).")
        }
    })?;
    std::fs::read(&aus).map_err(|_| "Das Werkzeug hat keine Ausgabedatei erzeugt.".to_string())
}

/// PDF mit AES-256 verschlüsseln (qpdf --encrypt), Nutzer- und Besitzer-Passwort identisch.
#[tauri::command(async)]
pub async fn pdf_verschluesseln(
    app: tauri::AppHandle,
    daten_base64: String,
    passwort: String,
) -> Result<String, String> {
    pruefe_passwort(&passwort)?;
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let ausgabe = tauri::async_runtime::spawn_blocking(move || {
        // Benannte Form (qpdf ≥ 11.7): Passwörter mit führendem „-" sind so kein Flag
        let args = vec![
            "--encrypt".to_string(),
            format!("--user-password={passwort}"),
            format!("--owner-password={passwort}"),
            "--bits=256".to_string(),
            "--".to_string(),
        ];
        qpdf_lauf(&app, &bytes, &args, "Verschlüsseln fehlgeschlagen")
    })
    .await
    .map_err(|_| "Verschlüsseln abgebrochen.".to_string())??;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}

/// PDF entschlüsseln (qpdf --decrypt, Passwort über Argumentdatei).
#[tauri::command(async)]
pub async fn pdf_entschluesseln(
    app: tauri::AppHandle,
    daten_base64: String,
    passwort: String,
) -> Result<String, String> {
    pruefe_passwort(&passwort)?;
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let ausgabe = tauri::async_runtime::spawn_blocking(move || {
        let args = vec!["--decrypt".to_string(), format!("--password={passwort}")];
        qpdf_lauf(&app, &bytes, &args, "Entschlüsseln fehlgeschlagen")
    })
    .await
    .map_err(|_| "Entschlüsseln abgebrochen.".to_string())??;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
}

/// PDF komprimieren: Ghostscript (Bild-Downsampling, /ebook) – deutlich stärker als qpdf.
#[tauri::command(async)]
pub async fn pdf_komprimieren(
    app: tauri::AppHandle,
    daten_base64: String,
) -> Result<String, String> {
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    let gs = finde_ghostscript().ok_or_else(|| {
        "Ghostscript ist nicht installiert. Installation: `brew install ghostscript`.".to_string()
    })?;
    let ausgabe = tauri::async_runtime::spawn_blocking(move || {
        let ordner = TempOrdner::neu(&app)?;
        let ein = ordner.schreibe("ein.pdf", &bytes)?;
        let aus = ordner.datei("aus.pdf");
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
        .map_err(|f| format!("Komprimieren fehlgeschlagen: {f}"))?;
        std::fs::read(&aus).map_err(|_| "Das Werkzeug hat keine Ausgabedatei erzeugt.".to_string())
    })
    .await
    .map_err(|_| "Komprimieren abgebrochen.".to_string())??;
    Ok(crate::dateien::base64_kodieren(&ausgabe))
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
    let soffice = finde_soffice().ok_or_else(|| {
        "LibreOffice ist nicht installiert. Installation: `brew install --cask libreoffice` oder von libreoffice.org – danach dieses Werkzeug erneut öffnen.".to_string()
    })?;
    let ordner = TempOrdner::neu(app)?;
    let arbeitsordner = ordner.datei("arbeit");
    let profilordner = ordner.datei("profil");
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
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(|f| format!("LibreOffice konnte nicht gestartet werden: {f}"))?;
        // 90-s-Timeout wie die Referenz: pollen, dann hart beenden
        let frist = std::time::Instant::now() + std::time::Duration::from_secs(90);
        loop {
            match kind.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) if std::time::Instant::now() > frist => {
                    let _ = kind.kill();
                    let _ = kind.wait(); // einsammeln, sonst bleibt ein Zombie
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

    drop(ordner); // räumt Arbeits- und Profilordner auf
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suchpfade_liefern_nur_existierende_dateien() {
        // /usr/bin/true existiert auf jedem macOS – das Muster funktioniert
        assert!(finde_in_suchpfaden("true").is_some());
        assert!(finde_in_suchpfaden("gibt-es-sicher-nicht-xyz").is_none());
    }

    #[test]
    fn passwoerter_mit_zeilenumbruch_werden_abgelehnt() {
        assert!(pruefe_passwort("geheim-123").is_ok());
        assert!(pruefe_passwort("").is_err());
        assert!(pruefe_passwort("a\nb").is_err());
        // Führendes „-" ist erlaubt, weil die Passwörter als --user-password=… übergeben werden
        assert!(pruefe_passwort("-startet-mit-minus").is_ok());
    }

    #[test]
    fn zufall_hex_ist_32_zeichen_und_verschieden() {
        let a = zufall_hex();
        let b = zufall_hex();
        assert_eq!(a.len(), 32);
        assert_ne!(a, b);
    }
}
