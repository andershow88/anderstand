//! Anderstand – native Schicht (Tauri 2).
//!
//! Bewusst dünn: Hier liegen nur Tauri-Commands für das, was das Webview nicht selbst
//! kann oder nativ besser geht (SQLite, Schlüsselbund, Dateisystem, OCR, Fenster).
//! Die Fachlogik lebt UI-frei in `src/core/` (TypeScript) – siehe docs/02.

/// Startet die Tauri-App (Einstiegspunkt für `main.rs`).
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("Fehler beim Starten von Anderstand");
}
