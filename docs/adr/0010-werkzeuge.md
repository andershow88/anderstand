# ADR 0010: Werkzeuge (Phase 5) — Entscheidungen

Status: akzeptiert · Datum: 2026-08-23

## Kontext

Phase 5 portiert Merkulys MerkurTools (19 Endpunkte) in die lokale App. Die Referenz
nutzt PdfPig/PDFsharp/PDFtoImage/Tesseract/QRCoder unter .NET — hier gilt der
Stufenplan aus docs/04: reines JS → Rust/nativ → optionale CLI mit klarer Meldung.

## Entscheidungen

1. **PDF-Basis in TypeScript (pdf-lib + pdfjs)**: zusammenführen, Seiten
   extrahieren/löschen/rotieren, Info, Metadaten, Bilder→PDF, Wasserzeichen
   (Merkuly-Parameter: Bold 64, Alpha 60/255, −35°, Farb-Presets), PDF→Bilder
   über pdfjs-Canvas + eigenem ZIP-Writer (STORE — PNGs sind schon komprimiert,
   spart die Abhängigkeit).
2. **OCR über macOS Vision** (objc2-vision, VNRecognizeTextRequest accurate,
   de-DE/en-US, spawn_blocking): on-device, 0 MB Bundle, deutlich besser als
   Tesseract für Deutsch. BoundingBoxes gehen an den Webview; das
   „durchsuchbare PDF" entsteht dort als unsichtbarer Textlayer (pdf-lib,
   opacity 0) über dem Original. tesseract.js-Fallback bewusst weggelassen
   (nur-macOS-App; docs/04 erlaubt ihn, verlangt ihn nicht).
3. **Verschlüsseln/Entschlüsseln über qpdf (AES-256), Komprimieren über
   Ghostscript (/ebook)** — anders als Merkulys PDFsharp-Weg, weil es unter
   Rust keine gepflegte PDF-Verschlüsselungs-Bibliothek gibt und Ghostscript
   „dramatisch" besser komprimiert (Merkuly-Kommentar). Beide sind optional:
   Erkennung über feste Suchpfade (Homebrew/System), fehlt das Tool, kommt
   eine deutsche Meldung mit `brew install`-Hinweis (Akzeptanz 5.3).
4. **Office↔PDF und PDF/A-2 über installiertes LibreOffice** mit Merkulys
   exakter Kommandozeile (frisches UserInstallation-Profil je Aufruf,
   headless, 90-s-Timeout, Filter `writer_pdf_Export:SelectPdfVersion=2`).
5. **Kein generischer Prozess-Command**: Die WebView kann nur die fest
   definierten Operationen starten; Argumente sind Literale, Nutzereingaben
   fließen nie in Kommandozeilen (Passwörter als eigenes argv-Element).
6. **Kleinwerkzeuge**: Passwort-Generator mit Merkulys verwechslungsarmen
   Zeichensätzen (CSPRNG, Rejection-Sampling, Fisher-Yates); Hash MD5
   (eigene RFC-1321-Implementierung, WebCrypto kann kein MD5) + SHA-1/256;
   QR über `uqr` (ECC Q, Modulgröße 5–50, Vorlagen wie die Referenz);
   KI-Stichpunkte mit Merkulys Prompt (18 000-Zeichen-Deckel, Scan-Hinweis).
7. **Ergebnisse laufen über `werkzeug_exportieren`** (Speichern-Dialog,
   Endungs-Whitelist, Systempfad-Sperre) — kein Download-Link-Muster.

## Konsequenzen

- OCR/PDF-Rendern großer Dokumente läuft seitenweise im Webview; bei Bedarf
  kann es später an das Job-System (4.1) angebunden werden.
- Rotieren über pdf-lib `setRotation` (additiv), nicht PDFsharp.
