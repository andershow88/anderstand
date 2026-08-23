//! Externe Links: öffnet http(s)-URLs im macOS-Standardbrowser (`/usr/bin/open`).
//! Markdown- und Quellen-Links im Webview rufen diesen Command statt zu navigieren;
//! die CSP (tauri.conf.json) verhindert Fremdinhalte. Ein nativer Navigations-Handler
//! ist mit dem Config-Fenster nicht verfügbar (Tauri-Builder bietet on_navigation nicht).

use tauri_plugin_http::reqwest;

/// Nur http(s) zulassen – file:, tauri: o. Ä. wären ein Sicherheitsrisiko.
fn pruefe_browser_url(url: &str) -> Result<reqwest::Url, String> {
    let geparst = reqwest::Url::parse(url.trim()).map_err(|_| "Ungültige URL.".to_string())?;
    match geparst.scheme() {
        "http" | "https" => Ok(geparst),
        _ => Err("Nur http(s)-Links können geöffnet werden.".to_string()),
    }
}

#[tauri::command]
pub fn url_im_browser_oeffnen(url: String) -> Result<(), String> {
    let geparst = pruefe_browser_url(&url)?;
    std::process::Command::new("/usr/bin/open")
        .arg(geparst.as_str())
        .spawn()
        .map_err(|f| format!("Browser konnte nicht geöffnet werden: {f}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nur_http_und_https_sind_erlaubt() {
        assert!(pruefe_browser_url("https://example.org/seite").is_ok());
        assert!(pruefe_browser_url("http://example.org").is_ok());
        assert!(pruefe_browser_url("file:///etc/passwd").is_err());
        assert!(pruefe_browser_url("javascript:alert(1)").is_err());
        assert!(pruefe_browser_url("kein url").is_err());
    }
}
