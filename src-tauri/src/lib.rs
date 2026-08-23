//! Anderstand – native Schicht (Tauri 2).
//!
//! Bewusst dünn: Hier liegen nur Tauri-Commands für das, was das Webview nicht selbst
//! kann oder nativ besser geht (SQLite, Schlüsselbund, Dateisystem, OCR, Fenster).
//! Die Fachlogik lebt UI-frei in `src/core/` (TypeScript) – siehe docs/02.

mod browser;
mod dateien;
mod db;
mod migrationen;
mod schluesselbund;
mod url_laden;
mod verbindungstest;

use std::sync::Mutex;

use tauri::Manager;

pub(crate) use konstanten::DATENORDNER;

mod konstanten {
    /// Name des Datenordners unter `~/Library/Application Support/` (docs/02 §5).
    pub const DATENORDNER: &str = "Anderstand";
}

/// Startet die Tauri-App (Einstiegspunkt für `main.rs`).
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            db::registriere_vec_erweiterung();
            let ordner = app.path().data_dir()?.join(DATENORDNER);
            let pfad = db::datenbank_pfad(&ordner);
            let mut conn = db::oeffnen(&pfad)?;
            let neu = migrationen::migrieren(&mut conn)?;
            if cfg!(debug_assertions) {
                eprintln!(
                    "Datenbank: {} ({neu} Migration(en) neu angewandt)",
                    pfad.display()
                );
            }
            schluesselbund::initialisieren().map_err(std::io::Error::other)?;
            app.manage(db::Db(Mutex::new(conn)));

            // Rückfallebene: Das Fenster startet unsichtbar und wird vom Webview gezeigt.
            // Scheitert das (JS-Fehler beim Start), holt dieser Thread es nach 2 s hervor.
            if let Some(fenster) = app.get_webview_window("main") {
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(2));
                    if !fenster.is_visible().unwrap_or(true) {
                        let _ = fenster.show();
                    }
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db::db_query,
            dateien::anhang_speichern,
            dateien::anhang_lesen,
            dateien::anhang_loeschen,
            dateien::bildschirmfoto_aufnehmen,
            dateien::export_schreiben,
            dateien::bild_exportieren,
            schluesselbund::keychain_set,
            schluesselbund::keychain_get,
            schluesselbund::keychain_vorhanden,
            schluesselbund::keychain_delete,
            verbindungstest::provider_testen,
            url_laden::url_laden,
            browser::url_im_browser_oeffnen
        ])
        .run(tauri::generate_context!())
        .expect("Fehler beim Starten von Anderstand");
}
