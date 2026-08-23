//! Verbindungstest für Anbieter – läuft vollständig in Rust: Der Key wandert
//! Keychain → HTTP-Header → Antwort und erreicht nie das Webview, die DB oder Logs.

use std::time::{Duration, Instant};

use serde::Serialize;
use tauri_plugin_http::reqwest;

use crate::schluesselbund;

const TIMEOUT: Duration = Duration::from_secs(20);
pub const OPENAI_MODELS_URL: &str = "https://api.openai.com/v1/models";

#[derive(Debug, Serialize)]
pub struct TestErgebnis {
    pub ok: bool,
    pub status: Option<u16>,
    pub dauer_ms: u64,
    pub meldung: String,
}

/// Deutsche Bewertung eines HTTP-Status – bewusst ohne Antwort-Body,
/// denn Anbieter-Fehlertexte können den (maskierten) Key enthalten.
pub fn bewerte_status(provider: &str, status: u16) -> (bool, String) {
    match status {
        200..=299 => (true, format!("Verbindung erfolgreich (HTTP {status}).")),
        401 | 403 => (false, format!("Der {provider}-Key ist ungültig oder gesperrt (HTTP {status}).")),
        429 => (false, "Rate-Limit erreicht – der Key ist gültig, aber gerade gedrosselt (HTTP 429).".to_string()),
        500..=599 => (false, format!("Der Anbieter meldet einen Serverfehler (HTTP {status}). Bitte später erneut versuchen.")),
        andere => (false, format!("Unerwartete Antwort (HTTP {andere}).")),
    }
}

/// Netzwerkfehler verständlich machen – ohne Fehlerkette, die Header/URL-Details tragen könnte.
fn netzfehler_meldung(fehler: &reqwest::Error) -> String {
    if fehler.is_timeout() {
        "Zeitüberschreitung – der Anbieter ist nicht erreichbar.".to_string()
    } else if fehler.is_connect() {
        "Keine Verbindung zum Anbieter – bitte Internetverbindung prüfen.".to_string()
    } else {
        "Anfrage fehlgeschlagen – bitte später erneut versuchen.".to_string()
    }
}

async fn teste_openai(key: &str) -> Result<TestErgebnis, String> {
    let client = reqwest::Client::builder()
        .timeout(TIMEOUT)
        .build()
        .map_err(|_| "HTTP-Client konnte nicht erstellt werden.".to_string())?;
    let start = Instant::now();
    let antwort = client
        .get(OPENAI_MODELS_URL)
        .bearer_auth(key.trim())
        .send()
        .await;
    let dauer_ms = start.elapsed().as_millis() as u64;
    match antwort {
        Ok(res) => {
            let status = res.status().as_u16();
            let (ok, meldung) = bewerte_status("OpenAI", status);
            Ok(TestErgebnis {
                ok,
                status: Some(status),
                dauer_ms,
                meldung,
            })
        }
        Err(fehler) => Ok(TestErgebnis {
            ok: false,
            status: None,
            dauer_ms,
            meldung: netzfehler_meldung(&fehler),
        }),
    }
}

/// Testet die Verbindung eines Anbieters mit dem hinterlegten Key (0.5: OpenAI).
#[tauri::command]
pub async fn provider_testen(provider: String) -> Result<TestErgebnis, String> {
    let Some(key) = schluesselbund::lesen(&provider)? else {
        return Err("Für diesen Anbieter ist kein Key im Schlüsselbund hinterlegt.".to_string());
    };
    match provider.as_str() {
        "openai" => teste_openai(&key).await,
        _ => Err(
            "Der Verbindungstest für diesen Anbieter folgt mit den Adaptern (Aufgabe 1.4)."
                .to_string(),
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn statusbewertung_deckt_die_faelle_ab() {
        assert!(bewerte_status("OpenAI", 200).0);
        assert!(bewerte_status("OpenAI", 204).0);
        let (ok, meldung) = bewerte_status("OpenAI", 401);
        assert!(!ok);
        assert!(meldung.contains("ungültig"));
        assert!(!bewerte_status("OpenAI", 429).0);
        assert!(!bewerte_status("OpenAI", 503).0);
        assert!(!bewerte_status("OpenAI", 302).0);
    }

    #[test]
    fn meldungen_enthalten_nie_einen_key() {
        // Die Bewertung kennt den Key gar nicht – sie arbeitet nur mit Provider-Name und Status.
        for status in [200u16, 401, 429, 500, 302] {
            let (_, meldung) = bewerte_status("OpenAI", status);
            assert!(!meldung.to_lowercase().contains("sk-"));
        }
    }

    #[test]
    fn openai_url_ist_der_models_endpunkt() {
        assert_eq!(OPENAI_MODELS_URL, "https://api.openai.com/v1/models");
    }
}
