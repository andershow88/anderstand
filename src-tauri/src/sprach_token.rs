//! Diktat-Token (6.2): tauscht den Azure-Speech-Key aus dem Schlüsselbund gegen ein
//! kurzlebiges Bearer-Token (10 Min) – nur das Token erreicht den Webview, nie der Key.

use serde::Serialize;
use tauri_plugin_http::reqwest;

#[derive(Serialize)]
pub struct SprachToken {
    pub token: String,
    pub region: String,
}

fn region_normalisieren(roh: &str) -> String {
    roh.trim().to_lowercase().replace(' ', "")
}

#[tauri::command(async)]
pub async fn azure_speech_token(app: tauri::AppHandle) -> Result<SprachToken, String> {
    let key = crate::schluesselbund::lesen("azure-speech")?.ok_or_else(|| {
        "Für Azure Speech ist kein API-Key hinterlegt (Einstellungen → Anbieter & Keys)."
            .to_string()
    })?;
    let app_fuer_region = app.clone();
    let region =
        tauri::async_runtime::spawn_blocking(move || region_aus_settings(&app_fuer_region))
            .await
            .map_err(|_| "Token-Abruf abgebrochen.".to_string())??;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|_| "HTTP-Client konnte nicht erstellt werden.".to_string())?;
    let antwort = client
        .post(format!(
            "https://{region}.api.cognitive.microsoft.com/sts/v1.0/issueToken"
        ))
        .header("Ocp-Apim-Subscription-Key", key.trim())
        .header("Content-Length", "0")
        .send()
        .await
        .map_err(|_| {
            "Azure Speech ist nicht erreichbar – bitte Internetverbindung prüfen.".to_string()
        })?;
    if antwort.status() == 401 || antwort.status() == 403 {
        return Err(
            "Der Azure-Speech-Key ist ungültig (Einstellungen → Anbieter & Keys).".to_string(),
        );
    }
    if !antwort.status().is_success() {
        return Err(format!("Azure Speech: HTTP {}.", antwort.status().as_u16()));
    }
    let token = antwort
        .text()
        .await
        .map_err(|_| "Token konnte nicht gelesen werden.".to_string())?;
    Ok(SprachToken { token, region })
}

/// Region aus der settings-Tabelle (gleiche Quelle wie das TS-Setting).
fn region_aus_settings(app: &tauri::AppHandle) -> Result<String, String> {
    use tauri::Manager;
    let db = app.state::<crate::db::Db>();
    let conn =
        db.0.lock()
            .map_err(|_| "Datenbank blockiert.".to_string())?;
    let wert: Option<String> = conn
        .query_row(
            "SELECT wert FROM settings WHERE schluessel = 'provider.azure-speech.region'",
            [],
            |zeile| zeile.get(0),
        )
        .ok();
    let region = region_normalisieren(&wert.unwrap_or_default());
    if region.is_empty() {
        return Err(
            "Für Azure Speech fehlt die Region (Einstellungen → Anbieter & Keys → Azure Speech)."
                .to_string(),
        );
    }
    Ok(region)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn region_wird_normalisiert() {
        assert_eq!(
            region_normalisieren(" Germany West Central "),
            "germanywestcentral"
        );
        assert_eq!(region_normalisieren("westeurope"), "westeurope");
        assert_eq!(region_normalisieren(""), "");
    }
}
