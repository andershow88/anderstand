//! OCR über macOS Vision (5.2): erkennt Text in PNG/JPEG-Bytes, on-device, ohne Netz.
//! Liefert je Zeile Text, Konfidenz und normalisierte BoundingBox (Ursprung unten links,
//! wie PDF-Koordinaten) – Grundlage für das „durchsuchbare PDF" im Webview.

use objc2::rc::autoreleasepool;
use objc2::AnyThread;
use objc2_foundation::{ns_string, NSArray, NSData, NSDictionary, NSString};
use objc2_vision::{
    VNImageRequestHandler, VNRecognizeTextRequest, VNRequest, VNRequestTextRecognitionLevel,
};
use serde::Serialize;

#[derive(Serialize, Clone)]
pub struct OcrZeile {
    pub text: String,
    /// 0.0–1.0 (Vision quantisiert grob: 0.3/0.5/1.0).
    pub konfidenz: f32,
    /// Normalisierte Box (0–1), Ursprung unten links.
    pub x: f64,
    pub y: f64,
    pub breite: f64,
    pub hoehe: f64,
}

// Sicherheit: reine ObjC-Aufrufe der dokumentierten Vision-API; Speicher über
// Retained/autoreleasepool, keine rohen Pointer über die Funktionsgrenze hinaus.
#[allow(unsafe_code)]
fn vision_ocr(bilddaten: &[u8]) -> Result<Vec<OcrZeile>, String> {
    autoreleasepool(|_| {
        let daten = NSData::with_bytes(bilddaten);
        let optionen: &NSDictionary<NSString, objc2::runtime::AnyObject> = &NSDictionary::new();
        let handler = VNImageRequestHandler::initWithData_options(
            VNImageRequestHandler::alloc(),
            &daten,
            optionen,
        );
        let request = VNRecognizeTextRequest::new();
        request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
        request.setRecognitionLanguages(&NSArray::from_slice(&[
            ns_string!("de-DE"),
            ns_string!("en-US"),
        ]));
        request.setUsesLanguageCorrection(true);
        let requests: &NSArray<VNRequest> = &NSArray::from_slice(&[request.as_ref() as &VNRequest]);
        handler
            .performRequests_error(requests)
            .map_err(|f| format!("Vision-OCR fehlgeschlagen: {}", f.localizedDescription()))?;
        let mut zeilen = Vec::new();
        if let Some(beobachtungen) = request.results() {
            for beobachtung in beobachtungen.iter() {
                let kasten = unsafe { beobachtung.boundingBox() };
                if let Some(bester) = beobachtung.topCandidates(1).iter().next() {
                    zeilen.push(OcrZeile {
                        text: bester.string().to_string(),
                        konfidenz: bester.confidence(),
                        x: kasten.origin.x,
                        y: kasten.origin.y,
                        breite: kasten.size.width,
                        hoehe: kasten.size.height,
                    });
                }
            }
        }
        Ok(zeilen)
    })
}

/// Erkennt Text in einem PNG/JPEG (Base64). Läuft auf einem Blocking-Thread.
#[tauri::command(async)]
pub async fn ocr_erkennen(daten_base64: String) -> Result<Vec<OcrZeile>, String> {
    let bytes = crate::dateien::base64_dekodieren(&daten_base64)?;
    if bytes.is_empty() {
        return Err("Das Bild ist leer.".to_string());
    }
    tauri::async_runtime::spawn_blocking(move || vision_ocr(&bytes))
        .await
        .map_err(|_| "OCR-Thread abgebrochen.".to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn leeres_bild_liefert_fehler() {
        assert!(vision_ocr(&[]).is_err());
        assert!(vision_ocr(&[1, 2, 3]).is_err());
    }

    // OCR-Smoke (docs/04 Teststrategie): winziges PNG darf leer erkennen oder sauber ablehnen,
    // aber nie abstürzen; die Fehlermeldung bleibt deutsch.
    #[test]
    fn winziges_png_stuerzt_nicht_ab() {
        use base64::Engine as _;
        let png = base64::engine::general_purpose::STANDARD
            .decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")
            .unwrap();
        match vision_ocr(&png) {
            Ok(zeilen) => assert!(zeilen.is_empty()),
            Err(meldung) => assert!(meldung.contains("Vision-OCR")),
        }
    }
}
