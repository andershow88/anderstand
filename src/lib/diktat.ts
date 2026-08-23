// Diktat (6.2): kontinuierliche Erkennung über das Azure Speech SDK – Live-Transkript
// wie Merkulys voice.js; der Key bleibt in Rust, der Webview bekommt nur das 10-Min-Token.
// stopp() ist idempotent; bei Abbruch/Startfehler wird der Erkenner immer geschlossen
// (Mikrofon freigeben).
import { diktatToken } from "@/app/voice";

export interface DiktatSitzung {
  stopp: () => Promise<void>;
}

export async function diktatStarten(
  onZwischenstand: (text: string) => void,
  onErkannt: (text: string) => void,
  onFehler: (meldung: string) => void,
): Promise<DiktatSitzung> {
  const sdk = await import("microsoft-cognitiveservices-speech-sdk");
  const { token, region } = await diktatToken();
  const konfiguration = sdk.SpeechConfig.fromAuthorizationToken(token, region);
  konfiguration.speechRecognitionLanguage = "de-DE";
  const audio = sdk.AudioConfig.fromDefaultMicrophoneInput();
  const erkenner = new sdk.SpeechRecognizer(konfiguration, audio);

  let geschlossen = false;
  function schliessen() {
    if (geschlossen) return;
    geschlossen = true;
    try {
      erkenner.close();
    } catch {
      // bereits geschlossen
    }
    try {
      audio.close();
    } catch {
      // bereits geschlossen
    }
  }

  const stopp = () =>
    new Promise<void>((erfolg) => {
      if (geschlossen) {
        erfolg();
        return;
      }
      erkenner.stopContinuousRecognitionAsync(
        () => {
          schliessen();
          erfolg();
        },
        () => {
          schliessen();
          erfolg();
        },
      );
    });

  erkenner.recognizing = (_s, e) => {
    if (!geschlossen && e.result.text) onZwischenstand(e.result.text);
  };
  erkenner.recognized = (_s, e) => {
    if (!geschlossen && e.result.reason === sdk.ResultReason.RecognizedSpeech && e.result.text) {
      onErkannt(`${e.result.text} `);
    }
  };
  erkenner.canceled = (_s, e) => {
    if (e.reason === sdk.CancellationReason.Error) {
      schliessen();
      onFehler(
        e.errorDetails?.includes("microphone") || e.errorDetails?.includes("permission")
          ? "Kein Mikrofon-Zugriff – bitte in den Systemeinstellungen erlauben."
          : "Diktat abgebrochen – bitte Azure-Speech-Key und Region prüfen.",
      );
    }
  };

  try {
    await new Promise<void>((erfolg, fehl) => {
      erkenner.startContinuousRecognitionAsync(erfolg, (f) => fehl(new Error(String(f))));
    });
  } catch (fehler) {
    schliessen();
    throw fehler;
  }

  return { stopp };
}
