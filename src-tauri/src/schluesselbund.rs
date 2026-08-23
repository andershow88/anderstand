//! API-Keys im macOS-Schlüsselbund (docs/02 §5): Service „Anderstand", Account = Provider-Id.
//! Keys erreichen nie DB, Dateien oder Logs; das Webview holt sie nur kurzlebig für einen Aufruf.

use std::sync::Once;

use keyring_core::{Entry, Error as KeyringFehler};

/// Schlüsselbund-Dienstname; Debug-Builds nutzen einen eigenen Eintrag,
/// damit Entwicklung die echten Keys nicht berührt.
pub const DIENST: &str = if cfg!(debug_assertions) {
    "Anderstand-Dev"
} else {
    "Anderstand"
};

/// Provider-Ids, für die Keys abgelegt werden dürfen (Tabelle in docs/05 §2).
pub const PROVIDER: &[&str] = &[
    "openai",
    "azure-openai",
    "gemini",
    "xai",
    "elevenlabs",
    "fishaudio",
    "azure-speech",
    "openregister",
];

static STORE: Once = Once::new();

/// Registriert den macOS-Keychain-Store genau einmal (Aufruf im Tauri-Setup).
pub fn initialisieren() -> Result<(), String> {
    let mut fehler: Option<String> = None;
    STORE.call_once(
        || match apple_native_keyring_store::keychain::Store::new() {
            Ok(store) => keyring_core::set_default_store(store),
            Err(e) => fehler = Some(format!("Schlüsselbund nicht verfügbar: {e}")),
        },
    );
    match fehler {
        Some(f) => Err(f),
        None => Ok(()),
    }
}

fn pruefe_provider(provider: &str) -> Result<(), String> {
    if PROVIDER.contains(&provider) {
        Ok(())
    } else {
        Err(format!("Unbekannter Anbieter: {provider}"))
    }
}

fn eintrag(provider: &str) -> Result<Entry, String> {
    pruefe_provider(provider)?;
    Entry::new(DIENST, provider)
        .map_err(|e| format!("Schlüsselbund-Eintrag konnte nicht angelegt werden: {e}"))
}

/// Speichert einen Key. Der Wert taucht bewusst in keiner Fehlermeldung auf.
pub fn setzen(provider: &str, key: &str) -> Result<(), String> {
    if key.trim().is_empty() {
        return Err("Der API-Key darf nicht leer sein.".to_string());
    }
    eintrag(provider)?
        .set_password(key)
        .map_err(|e| format!("Key konnte nicht gespeichert werden: {e}"))
}

/// Liest einen Key; `Ok(None)`, wenn keiner hinterlegt ist.
pub fn lesen(provider: &str) -> Result<Option<String>, String> {
    match eintrag(provider)?.get_password() {
        Ok(key) => Ok(Some(key)),
        Err(KeyringFehler::NoEntry) => Ok(None),
        Err(e) => Err(format!("Key konnte nicht gelesen werden: {e}")),
    }
}

/// Löscht einen Key; kein Fehler, wenn keiner existiert.
pub fn loeschen(provider: &str) -> Result<(), String> {
    match eintrag(provider)?.delete_credential() {
        Ok(()) | Err(KeyringFehler::NoEntry) => Ok(()),
        Err(e) => Err(format!("Key konnte nicht gelöscht werden: {e}")),
    }
}

#[tauri::command]
pub fn keychain_set(provider: String, key: String) -> Result<(), String> {
    setzen(&provider, &key)
}

/// Liefert nur, OB ein Key existiert – der Wert selbst bleibt in der nativen Schicht,
/// bis ihn ein Anbieter-Aufruf (0.6) kurzlebig anfordert.
#[tauri::command]
pub fn keychain_vorhanden(provider: String) -> Result<bool, String> {
    lesen(&provider).map(|key| key.is_some())
}

#[tauri::command]
pub fn keychain_delete(provider: String) -> Result<(), String> {
    loeschen(&provider)
}

/// Liefert den Key kurzlebig an einen unmittelbar folgenden Anbieter-Aufruf (docs/02 §3).
/// Aufrufer dürfen ihn weder speichern noch loggen.
#[tauri::command]
pub fn keychain_get(provider: String) -> Result<Option<String>, String> {
    lesen(&provider)
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::sync::{Mutex, MutexGuard};

    /// Der Default-Store ist global – Tests, die ihn nutzen, laufen deshalb nacheinander.
    static STORE_SPERRE: Mutex<()> = Mutex::new(());

    /// Tests laufen gegen den Mock-Store aus keyring-core – kein echter Schlüsselbund.
    fn mock_store() -> MutexGuard<'static, ()> {
        let sperre = STORE_SPERRE.lock().unwrap_or_else(|e| e.into_inner());
        keyring_core::set_default_store(keyring_core::mock::Store::new().expect("Mock-Store"));
        sperre
    }

    #[test]
    fn setzen_lesen_loeschen_roundtrip() {
        let _sperre = mock_store();
        assert_eq!(lesen("openai").unwrap(), None);
        setzen("openai", "sk-test-123").unwrap();
        assert_eq!(lesen("openai").unwrap().as_deref(), Some("sk-test-123"));
        setzen("openai", "sk-test-456").unwrap();
        assert_eq!(lesen("openai").unwrap().as_deref(), Some("sk-test-456"));
        loeschen("openai").unwrap();
        assert_eq!(lesen("openai").unwrap(), None);
        // Löschen ohne Eintrag ist kein Fehler
        loeschen("openai").unwrap();
    }

    #[test]
    fn unbekannte_provider_und_leere_keys_werden_abgewiesen() {
        let _sperre = mock_store();
        assert!(setzen("nicht-da", "x").is_err());
        assert!(lesen("nicht-da").is_err());
        assert!(setzen("openai", "  ").is_err());
    }

    #[test]
    fn fehlermeldungen_enthalten_nie_den_key() {
        let _sperre = mock_store();
        let geheim = "sk-super-geheim";
        let fehler = setzen("nicht-da", geheim).unwrap_err();
        assert!(!fehler.contains(geheim));
    }

    #[test]
    fn dienstname_trennt_debug_und_release() {
        assert!(DIENST.starts_with("Anderstand"));
        if cfg!(debug_assertions) {
            assert_eq!(DIENST, "Anderstand-Dev");
        }
    }
}
