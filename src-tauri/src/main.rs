// Verhindert ein zusätzliches Konsolenfenster im Release-Build (Tauri-Vorgabe).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    anderstand_lib::run()
}
