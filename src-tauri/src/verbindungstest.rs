//! Verbindungstest für Anbieter – läuft vollständig in Rust: Der Key wandert
//! Keychain → HTTP-Header → Antwort und erreicht nie das Webview, die DB oder Logs.

use std::time::{Duration, Instant};

use serde::Serialize;
use tauri_plugin_http::reqwest;

use crate::schluesselbund;

const TIMEOUT: Duration = Duration::from_secs(20);
pub const OPENAI_MODELS_URL: &str = "https://api.openai.com/v1/models";
pub const XAI_MODELS_URL: &str = "https://api.x.ai/v1/models";
pub const GEMINI_MODELS_URL: &str = "https://generativelanguage.googleapis.com/v1beta/models";

/// Azure-Modelle-Endpunkt aus Endpoint + api-version (Merkuly nutzt bewusst /models,
/// nicht /deployments – letzteres läuft hinter ARM und wirft Timeouts).
/// Azure-Endpoint aus dem Webview absichern: nur HTTPS, nur Azure-Hosts, keine
/// Zugangsdaten/Sonderports – der Key geht sonst an beliebige Ziele.
pub fn pruefe_azure_endpoint(endpoint: &str) -> Result<String, String> {
    let url = reqwest::Url::parse(endpoint.trim())
        .map_err(|_| "Der Azure-Endpoint ist keine gültige URL.".to_string())?;
    if url.scheme() != "https" {
        return Err("Der Azure-Endpoint muss mit https:// beginnen.".to_string());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("Der Azure-Endpoint darf keine Zugangsdaten enthalten.".to_string());
    }
    if url.port().is_some() {
        return Err("Der Azure-Endpoint darf keinen Port enthalten.".to_string());
    }
    let host = url.host_str().unwrap_or_default().to_lowercase();
    // Nur die Azure-KI-Dienste – nicht jeder Kunden-Host unter *.azure.com (cloudapp!)
    let erlaubt = [
        ".openai.azure.com",
        ".cognitiveservices.azure.com",
        ".services.ai.azure.com",
        ".openai.azure.us",
        ".cognitiveservices.azure.us",
        ".openai.azure.cn",
        ".cognitiveservices.azure.cn",
    ];
    if !erlaubt.iter().any(|suffix| host.ends_with(suffix)) {
        return Err(
            "Der Azure-Endpoint muss auf einen Azure-Host zeigen (z. B. https://<ressource>.openai.azure.com/)."
                .to_string(),
        );
    }
    Ok(url.to_string())
}

pub fn azure_models_url(endpoint: &str, api_version: &str) -> String {
    let basis = endpoint.trim().trim_end_matches('/');
    let roh = format!("{basis}/openai/models");
    // Nutzereingaben trimmen und die api-version encodieren (Leerzeichen u. Ä.)
    match reqwest::Url::parse(&roh) {
        Ok(mut url) => {
            url.query_pairs_mut()
                .append_pair("api-version", api_version.trim());
            url.to_string()
        }
        Err(_) => format!("{roh}?api-version={}", api_version.trim()),
    }
}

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

enum Auth<'a> {
    Bearer(&'a str),
    Header(&'a str, &'a str),
}

async fn teste_get(anbieter: &str, url: &str, auth: Auth<'_>) -> Result<TestErgebnis, String> {
    let client = reqwest::Client::builder()
        .timeout(TIMEOUT)
        .build()
        .map_err(|_| "HTTP-Client konnte nicht erstellt werden.".to_string())?;
    let start = Instant::now();
    let anfrage = client.get(url);
    let anfrage = match auth {
        Auth::Bearer(key) => anfrage.bearer_auth(key.trim()),
        Auth::Header(name, wert) => anfrage.header(name, wert.trim()),
    };
    let antwort = anfrage.send().await;
    let dauer_ms = start.elapsed().as_millis() as u64;
    match antwort {
        Ok(res) => {
            let status = res.status().as_u16();
            // Gemini meldet ungültige Keys als HTTP 400
            let bewertet = if anbieter == "Google Gemini" && status == 400 {
                401
            } else {
                status
            };
            let (ok, meldung) = bewerte_status(anbieter, bewertet);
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
pub async fn provider_testen(
    provider: String,
    endpoint: Option<String>,
    api_version: Option<String>,
) -> Result<TestErgebnis, String> {
    let Some(key) = schluesselbund::lesen(&provider)? else {
        return Err("Für diesen Anbieter ist kein Key im Schlüsselbund hinterlegt.".to_string());
    };
    match provider.as_str() {
        "openai" => teste_get("OpenAI", OPENAI_MODELS_URL, Auth::Bearer(&key)).await,
        "xai" => teste_get("xAI", XAI_MODELS_URL, Auth::Bearer(&key)).await,
        "gemini" => {
            teste_get(
                "Google Gemini",
                GEMINI_MODELS_URL,
                Auth::Header("x-goog-api-key", &key),
            )
            .await
        }
        "azure-openai" => {
            let Some(endpoint) = endpoint.filter(|e| !e.trim().is_empty()) else {
                return Err(
                    "Für Azure OpenAI bitte zuerst den Endpoint eintragen (Einstellungen → Anbieter & Keys)."
                        .to_string(),
                );
            };
            let endpoint = pruefe_azure_endpoint(&endpoint)?;
            let version = api_version
                .filter(|v| !v.trim().is_empty())
                .unwrap_or_else(|| "2024-10-21".to_string());
            let url = azure_models_url(&endpoint, &version);
            teste_get("Azure OpenAI", &url, Auth::Header("api-key", &key)).await
        }
        _ => Err(
            "Der Verbindungstest für diesen Anbieter folgt mit den Voice-Funktionen (6.x)."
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
        assert_eq!(XAI_MODELS_URL, "https://api.x.ai/v1/models");
    }

    #[test]
    fn azure_endpoint_wird_nativ_validiert() {
        assert!(pruefe_azure_endpoint("https://mein.openai.azure.com/").is_ok());
        assert!(pruefe_azure_endpoint("https://mein.cognitiveservices.azure.com").is_ok());
        assert!(pruefe_azure_endpoint("https://foundry.services.ai.azure.com/openai/v1").is_ok());
        assert!(pruefe_azure_endpoint("http://mein.openai.azure.com/").is_err());
        assert!(pruefe_azure_endpoint("https://evil.example.org/").is_err());
        assert!(pruefe_azure_endpoint("https://azure.com.evil.org/").is_err());
        assert!(pruefe_azure_endpoint("https://evil.westeurope.cloudapp.azure.com/").is_err());
        assert!(pruefe_azure_endpoint("https://user:pw@mein.openai.azure.com/").is_err());
        assert!(pruefe_azure_endpoint("https://mein.openai.azure.com:8443/").is_err());
        assert!(pruefe_azure_endpoint("https://127.0.0.1/").is_err());
    }

    #[test]
    fn azure_url_wird_aus_endpoint_und_version_gebaut() {
        assert_eq!(
            azure_models_url("https://mein.openai.azure.com/", "2024-10-21"),
            "https://mein.openai.azure.com/openai/models?api-version=2024-10-21"
        );
        assert_eq!(
            azure_models_url("https://mein.openai.azure.com", "v1"),
            "https://mein.openai.azure.com/openai/models?api-version=v1"
        );
        // Nutzereingaben mit Leerzeichen werden getrimmt bzw. encodiert
        assert_eq!(
            azure_models_url(" https://mein.openai.azure.com ", " 2024-10-21 "),
            "https://mein.openai.azure.com/openai/models?api-version=2024-10-21"
        );
        assert_eq!(
            azure_models_url("https://mein.openai.azure.com", "a b"),
            "https://mein.openai.azure.com/openai/models?api-version=a+b"
        );
    }
}
