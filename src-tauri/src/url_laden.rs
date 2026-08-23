//! URL-Abruf für die URL-Analyse (2.3) mit SSRF-Schutz: private/lokale Netze und
//! Cloud-Metadata werden geblockt (fail-closed bei DNS-Fehlern), Redirects werden
//! manuell verfolgt und je Sprung erneut geprüft.

use std::net::{IpAddr, ToSocketAddrs};
use std::time::Duration;

use serde::Serialize;
use tauri_plugin_http::reqwest;

const TIMEOUT: Duration = Duration::from_secs(20);
const MAX_REDIRECTS: usize = 5;
const MAX_BYTES: usize = 2 * 1024 * 1024;
const USER_AGENT: &str = "Mozilla/5.0 (compatible; Anderstand/1.0)";

/// Gesperrte Ziele: Loopback, privat (RFC 1918), Link-Local/Metadata, ULA, unspezifiziert,
/// Multicast/Broadcast – strenger als Merkulys Bank-Setup (docs/04 2.3: private Netze blocken).
pub fn ist_gesperrte_ip(ip: &IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let o = v4.octets();
            v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_unspecified()
                || v4.is_broadcast()
                || v4.is_multicast()
                || o[0] == 0
                // Shared Address Space 100.64/10 (CGNAT)
                || (o[0] == 100 && (64..=127).contains(&o[1]))
        }
        IpAddr::V6(v6) => {
            v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_multicast()
                // Link-Local fe80::/10 und Unique Local fc00::/7
                || (v6.segments()[0] & 0xffc0) == 0xfe80
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                // IPv4-gemappte Adressen nach den V4-Regeln prüfen
                || v6.to_ipv4_mapped().is_some_and(|v4| ist_gesperrte_ip(&IpAddr::V4(v4)))
        }
    }
}

/// Prüft eine URL vor dem Abruf; liefert eine deutsche Fehlermeldung oder None.
pub fn pruefe_ssrf_ziel(url: &reqwest::Url) -> Option<String> {
    if url.scheme() != "http" && url.scheme() != "https" {
        return Some("URL muss mit http:// oder https:// beginnen.".to_string());
    }
    let host = url.host_str().unwrap_or_default().to_lowercase();
    if host.is_empty() {
        return Some("Ungültiger Host.".to_string());
    }
    if host == "localhost" || host == "ip6-localhost" || host.ends_with(".localhost") {
        return Some("Lokale Ziele sind nicht erlaubt.".to_string());
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        if ist_gesperrte_ip(&ip) {
            return Some("Diese IP-Adresse ist nicht erlaubt (privates/lokales Netz).".to_string());
        }
        return None;
    }
    // DNS fail-closed: nicht auflösbar oder gesperrte Adresse → ablehnen
    let port = url.port_or_known_default().unwrap_or(443);
    match (host.as_str(), port).to_socket_addrs() {
        Ok(adressen) => {
            let mut gefunden = false;
            for adresse in adressen {
                gefunden = true;
                if ist_gesperrte_ip(&adresse.ip()) {
                    return Some("Ziel-IP ist nicht erlaubt (privates/lokales Netz).".to_string());
                }
            }
            if !gefunden {
                return Some(
                    "Ziel-Host konnte nicht aufgelöst werden — Abruf abgelehnt.".to_string(),
                );
            }
            None
        }
        Err(_) => Some("Ziel-Host konnte nicht aufgelöst werden — Abruf abgelehnt.".to_string()),
    }
}

#[derive(Debug, Serialize)]
pub struct UrlInhalt {
    pub html: String,
    pub end_url: String,
    pub status: u16,
}

/// Lädt eine Webseite mit SSRF-Prüfung je Redirect-Sprung.
#[tauri::command(async)]
pub async fn url_laden(url: String) -> Result<UrlInhalt, String> {
    let client = reqwest::Client::builder()
        .timeout(TIMEOUT)
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(USER_AGENT)
        .build()
        .map_err(|_| "HTTP-Client konnte nicht erstellt werden.".to_string())?;

    let mut aktuelle = reqwest::Url::parse(url.trim()).map_err(|_| "Ungültige URL.".to_string())?;
    for _ in 0..=MAX_REDIRECTS {
        if let Some(fehler) = pruefe_ssrf_ziel(&aktuelle) {
            return Err(fehler);
        }
        let antwort = client.get(aktuelle.clone()).send().await.map_err(|e| {
            if e.is_timeout() {
                "Zeitüberschreitung beim Laden der Seite.".to_string()
            } else {
                "Die Seite konnte nicht geladen werden.".to_string()
            }
        })?;
        let status = antwort.status();
        if status.is_redirection() {
            let ziel = antwort
                .headers()
                .get(reqwest::header::LOCATION)
                .and_then(|h| h.to_str().ok())
                .ok_or_else(|| "Weiterleitung ohne Ziel.".to_string())?;
            aktuelle = aktuelle
                .join(ziel)
                .map_err(|_| "Ungültiges Weiterleitungsziel.".to_string())?;
            continue;
        }
        if !status.is_success() {
            return Err(format!(
                "Die Seite antwortete mit HTTP {}.",
                status.as_u16()
            ));
        }
        let bytes = antwort
            .bytes()
            .await
            .map_err(|_| "Die Seite konnte nicht gelesen werden.".to_string())?;
        let begrenzt = &bytes[..bytes.len().min(MAX_BYTES)];
        return Ok(UrlInhalt {
            html: String::from_utf8_lossy(begrenzt).into_owned(),
            end_url: aktuelle.to_string(),
            status: status.as_u16(),
        });
    }
    Err("Zu viele Weiterleitungen (mehr als 5).".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ip(s: &str) -> IpAddr {
        s.parse().unwrap()
    }

    #[test]
    fn private_und_lokale_adressen_sind_gesperrt() {
        for adresse in [
            "127.0.0.1",
            "10.1.2.3",
            "172.16.0.1",
            "172.31.255.255",
            "192.168.1.1",
            "169.254.169.254",
            "0.0.0.0",
            "100.64.0.1",
            "::1",
            "fe80::1",
            "fc00::1",
            "::ffff:10.0.0.1",
        ] {
            assert!(
                ist_gesperrte_ip(&ip(adresse)),
                "sollte gesperrt sein: {adresse}"
            );
        }
    }

    #[test]
    fn oeffentliche_adressen_sind_erlaubt() {
        for adresse in [
            "93.184.216.34",
            "172.32.0.1",
            "100.128.0.1",
            "2606:2800:220:1::1",
        ] {
            assert!(
                !ist_gesperrte_ip(&ip(adresse)),
                "sollte erlaubt sein: {adresse}"
            );
        }
    }

    #[test]
    fn url_pruefung_blockt_schema_und_localhost() {
        let u = |s: &str| reqwest::Url::parse(s).unwrap();
        assert!(pruefe_ssrf_ziel(&u("ftp://example.org/")).is_some());
        assert!(pruefe_ssrf_ziel(&u("http://localhost:8080/")).is_some());
        assert!(pruefe_ssrf_ziel(&u("http://api.localhost/")).is_some());
        assert!(pruefe_ssrf_ziel(&u("http://127.0.0.1/")).is_some());
        assert!(pruefe_ssrf_ziel(&u("http://192.168.0.10/x")).is_some());
    }
}
