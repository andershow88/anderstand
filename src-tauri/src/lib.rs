//! Anderstand – native Schicht (Tauri 2).
//!
//! Bewusst dünn: Hier liegen nur Tauri-Commands für das, was das Webview nicht selbst
//! kann oder nativ besser geht (SQLite, Schlüsselbund, Dateisystem, OCR, Fenster).
//! Die Fachlogik lebt UI-frei in `src/core/` (TypeScript) – siehe docs/02.

mod browser;
mod dateien;
mod db;
mod extern_werkzeuge;
mod migrationen;
mod ocr;
mod schluesselbund;
mod sprach_token;
mod system;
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
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            db::registriere_vec_erweiterung();
            let ordner = app.path().data_dir()?.join(DATENORDNER);
            extern_werkzeuge::werkzeug_cache_aufraeumen(app.handle());
            // Restore-Kandidat aus 7.2 VOR dem Öffnen einspielen; scheitert das Öffnen/Migrieren
            // danach, kommt die alte Datenbank zurück (Rollback-Kopie).
            let restauriert = system::restore_anwenden(&ordner);
            let pfad = db::datenbank_pfad(&ordner);
            let (conn, neu) =
                match db::oeffnen(&pfad)
                    .map_err(std::io::Error::other)
                    .and_then(|mut c| {
                        migrationen::migrieren(&mut c)
                            .map(|n| (c, n))
                            .map_err(std::io::Error::other)
                    }) {
                    Ok(paar) => paar,
                    Err(fehler) if restauriert && system::restore_rueckgaengig(&ordner) => {
                        eprintln!("Restore zurückgerollt: {fehler}");
                        system::restore_status_schreiben(
                            &ordner,
                            &format!("zurückgerollt: {fehler}"),
                        );
                        let mut c = db::oeffnen(&pfad)?;
                        let n = migrationen::migrieren(&mut c)?;
                        (c, n)
                    }
                    Err(fehler) => return Err(fehler.into()),
                };
            system::rollback_kopie_entfernen(&ordner);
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
            dateien::werkzeug_exportieren,
            dateien::bild_exportieren,
            schluesselbund::keychain_set,
            schluesselbund::keychain_get,
            schluesselbund::keychain_vorhanden,
            schluesselbund::keychain_delete,
            ocr::ocr_erkennen,
            extern_werkzeuge::externe_werkzeuge_status,
            extern_werkzeuge::pdf_verschluesseln,
            extern_werkzeuge::pdf_entschluesseln,
            extern_werkzeuge::pdf_komprimieren,
            extern_werkzeuge::office_zu_pdf,
            extern_werkzeuge::pdf_zu_office,
            extern_werkzeuge::pdf_zu_pdfa,
            sprach_token::azure_speech_token,
            system::backup_erstellen,
            system::restore_einspielen,
            system::verwaiste_dateien_loeschen,
            system::update_pruefen,
            system::restore_status_lesen,
            verbindungstest::provider_testen,
            url_laden::url_laden,
            browser::url_im_browser_oeffnen
        ])
        .run(tauri::generate_context!())
        .expect("Fehler beim Starten von Anderstand");
}
